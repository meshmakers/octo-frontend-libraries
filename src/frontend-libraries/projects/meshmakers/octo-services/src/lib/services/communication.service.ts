import {Injectable, inject} from '@angular/core';
import {HttpClient, HttpContext, HttpErrorResponse, HttpHeaders, HttpParams} from '@angular/common/http';
import {MM_OPTIONAL_REQUEST} from '@meshmakers/shared-services';
import {firstValueFrom, of, throwError} from 'rxjs';
import {catchError, map} from 'rxjs/operators';
import {CONFIGURATION_SERVICE} from './configuration.service';
import {injectOctoServicesT} from '../texts/octo-services-texts';
import {
  AdapterMetricsResultDto,
  AdapterMetricsSampleDto,
  DeploymentResultDto,
  PipelineExecutionDataDto,
  PipelineNodePropertiesDto,
  DebugPointNode,
  DebugPointDataDto,
  NodeDescriptorDto,
  RotateServiceAccountSecretResultDto,
  SetPipelineDebugResultDto
} from '../shared/communicationDtos';
import {
  MovePipelinesToAdapterRequestDto,
  MovePipelinesToAdapterResponseDto
} from '../shared/movePipelineDtos';
import {DomainConfigurationDto, WorkloadVariableDto} from '../shared/domainDtos';
import {Apollo} from 'apollo-angular';
import type {DocumentNode} from 'graphql';
import {TENANT_ID_PROVIDER, TenantIdProvider} from './tenant-provider';
import {OCTO_SILENT_ERRORS} from '../shared/octo-error-link';
import {CkMethodFallback} from '../shared/ck-method-fallback';
import {CommunicationDeploymentSiteDeployDocumentDto} from '../graphQL/communicationDeploymentSiteDeploy';
import {CommunicationDeploymentSiteUndeployDocumentDto} from '../graphQL/communicationDeploymentSiteUndeploy';
import {CommunicationDataFlowDeployDocumentDto} from '../graphQL/communicationDataFlowDeploy';
import {CommunicationDataFlowUndeployDocumentDto} from '../graphQL/communicationDataFlowUndeploy';
import {CommunicationPipelineTriggerDeployAllDocumentDto} from '../graphQL/communicationPipelineTriggerDeployAll';
import {CommunicationAdapterDeployUpdateDocumentDto} from '../graphQL/communicationAdapterDeployUpdate';
import {
  CommunicationAdapterRotateServiceAccountSecretDocumentDto,
  CommunicationAdapterRotateServiceAccountSecretMutationDto
} from '../graphQL/communicationAdapterRotateServiceAccountSecret';
import {
  CommunicationPipelineExecuteDocumentDto,
  CommunicationPipelineExecuteMutationDto
} from '../graphQL/communicationPipelineExecute';
import {CommunicationPipelineDeployDocumentDto} from '../graphQL/communicationPipelineDeploy';
import {CommunicationAdapterDeployDocumentDto} from '../graphQL/communicationAdapterDeploy';
import {CommunicationAdapterUndeployDocumentDto} from '../graphQL/communicationAdapterUndeploy';
import {CommunicationAdapterWakeDocumentDto} from '../graphQL/communicationAdapterWake';
import {CommunicationApplicationDeployDocumentDto} from '../graphQL/communicationApplicationDeploy';
import {CommunicationApplicationUndeployDocumentDto} from '../graphQL/communicationApplicationUndeploy';
import {CommunicationApplicationWakeDocumentDto} from '../graphQL/communicationApplicationWake';
import {CommunicationAdapterPoolDeployDocumentDto} from '../graphQL/communicationAdapterPoolDeploy';
import {CommunicationAdapterPoolUndeployDocumentDto} from '../graphQL/communicationAdapterPoolUndeploy';
import {CommunicationAdapterPoolWakeDocumentDto} from '../graphQL/communicationAdapterPoolWake';
import {
  CommunicationWorkloadTypeDocumentDto,
  CommunicationWorkloadTypeQueryDto
} from '../graphQL/communicationWorkloadType';

/** Communication writes that run a CK method through GraphQL and fall back to REST (AB#10949). */
export type CommunicationMethodOperation =
  'deployPool' | 'undeployPool' | 'deployWorkload' | 'undeployWorkload' | 'wakeWorkload' | 'deployDataFlow'
  | 'undeployDataFlow' | 'deployTrigger' | 'deployAdapterConfigurationUpdate' | 'rotateAdapterServiceAccountSecret'
  | 'executePipeline' | 'deployPipelineDefinition';

/** The workload kinds whose Deploy/Undeploy/Wake methods {@link CommunicationService} calls. */
export type WorkloadKind = 'Adapter' | 'Application' | 'AdapterPool';

const WORKLOAD_DOCUMENTS: Readonly<Record<WorkloadKind, Readonly<Record<'deploy' | 'undeploy' | 'wake', DocumentNode>>>> = {
  Adapter: {
    deploy: CommunicationAdapterDeployDocumentDto,
    undeploy: CommunicationAdapterUndeployDocumentDto,
    wake: CommunicationAdapterWakeDocumentDto
  },
  Application: {
    deploy: CommunicationApplicationDeployDocumentDto,
    undeploy: CommunicationApplicationUndeployDocumentDto,
    wake: CommunicationApplicationWakeDocumentDto
  },
  AdapterPool: {
    deploy: CommunicationAdapterPoolDeployDocumentDto,
    undeploy: CommunicationAdapterPoolUndeployDocumentDto,
    wake: CommunicationAdapterPoolWakeDocumentDto
  }
};

/**
 * The workload kind of a CK type id (`System.Communication/AdapterPool`, `System.Communication-4.19.0/Adapter-1`, ...),
 * or `null` for any other type.
 */
export function workloadKindOf(ckTypeId: string | null | undefined): WorkloadKind | null {
  const name = String(ckTypeId ?? '').split('/').pop()?.replace(/-\d+$/, '') ?? '';
  return name === 'Adapter' || name === 'Application' || name === 'AdapterPool' ? name : null;
}

/** The `warning` of a workload `Deploy-1` answer (`runtime.<workloads>.deploy.result.warning`), `null` when empty. */
function warningOf(data: unknown): string | null {
  const runtime = (data as {runtime?: Record<string, {deploy?: {result?: {warning?: string | null} | null} | null} | null>} | null)
    ?.runtime;
  const warning = Object.values(runtime ?? {}).map(m => m?.deploy?.result?.warning).find(w => !!w);
  return warning || null;
}

/** Result of {@link CommunicationService.deployWorkload}. */
export interface WorkloadDeployOutcome {
  /**
   * Set when an explicit Helm value overrode a typed CPU or memory setting of the workload: the deploy went ahead, the
   * user should see the text. `null` when there is none.
   */
  warning: string | null;
}

/**
 * Service for communication controller operations.
 * Handles adapter deployment, pipeline execution, and debugging.
 */
/** Options of the pipeline debug reads of {@link CommunicationService}. */
export interface PipelineDebugRequestOptions {
  /** Marks the read as optional (`MM_OPTIONAL_REQUEST`): a network-level failure is not reported as a lost backend. */
  optional?: boolean;
}

function debugRequestContext(options?: PipelineDebugRequestOptions): HttpContext {
  return new HttpContext().set(MM_OPTIONAL_REQUEST, options?.optional === true);
}

@Injectable({
  providedIn: 'root'
})
export class CommunicationService {
  private readonly httpClient = inject(HttpClient);
  private readonly configurationService = inject(CONFIGURATION_SERVICE);
  private readonly t = injectOctoServicesT();
  private readonly tenantIdProvider: TenantIdProvider | null = inject(TENANT_ID_PROVIDER, {optional: true});
  /** The host's Apollo client (current tenant's GraphQL endpoint); `null` in apps without GraphQL - they use REST. */
  private readonly apollo: Apollo | null = inject(Apollo, {optional: true});
  private readonly methodFallback = new CkMethodFallback('CommunicationService');

  /** Headers to prevent browser caching of debug/execution data. */
  private readonly noCacheHeaders = new HttpHeaders()
    .set('Cache-Control', 'no-cache, no-store');

  /**
   * Gets the base URL for communication services.
   */
  private get communicationServicesUrl(): string | undefined {
    return this.configurationService.config?.communicationServices;
  }

  // ============================================================================
  // CK methods with REST fallback (AB#10949)
  // ============================================================================

  /** True when the host provides Apollo with a default client (`Apollo.client` throws without one). */
  private hasApolloClient(): boolean {
    if (!this.apollo) {
      return false;
    }
    try {
      return !!this.apollo.client;
    } catch {
      return false;
    }
  }

  /**
   * Runs a communication write through its CK method and falls back to REST by the rules of {@link CkMethodFallback}.
   *
   * The method goes to the tenant of the host's Apollo client, which is the current tenant of `TENANT_ID_PROVIDER`.
   * A call for another tenant (or a host without Apollo or without the provider) uses REST, so a write never lands in
   * the wrong tenant. A refused method call rejects with a `CkMethodError` (`code`, `parameters`, `message` = the
   * controller's failure text); `communicationErrorMessageOf` reads it and the REST error the same way.
   */
  private async runMethod<T>(
    tenantId: string,
    operation: CommunicationMethodOperation,
    method: () => Promise<T>,
    rest: () => Promise<T>
  ): Promise<T> {
    if (!this.hasApolloClient() || !this.tenantIdProvider || (await this.tenantIdProvider()) !== tenantId) {
      return rest();
    }
    return this.methodFallback.run(tenantId, operation, method, rest);
  }

  /**
   * Runs one method mutation silently, without the Apollo cache and with `errorPolicy: 'none'`, so a refusal rejects
   * whatever default error policy the host sets and the caller shows its own message.
   */
  private async mutate<TData>(mutation: DocumentNode, variables: Record<string, unknown>): Promise<TData | null> {
    const result = await firstValueFrom(this.apollo!.mutate<TData>({
      mutation,
      variables,
      fetchPolicy: 'no-cache',
      // Pinned: a host default of 'all' or 'ignore' would resolve a GraphQL error and skip the REST fallback.
      errorPolicy: 'none',
      context: {[OCTO_SILENT_ERRORS]: true}
    }));
    return (result.data ?? null) as TData | null;
  }

  /**
   * The kind of a workload: from `workloadCkTypeId` when the caller has it, else read once with
   * `systemCommunicationDeployableWorkload(rtId)`. `null` when the workload is not found or of another type.
   */
  private async workloadKind(workloadRtId: string, workloadCkTypeId?: string): Promise<WorkloadKind | null> {
    const known = workloadKindOf(workloadCkTypeId);
    if (known) {
      return known;
    }
    const result = await firstValueFrom(this.apollo!.query<CommunicationWorkloadTypeQueryDto>({
      query: CommunicationWorkloadTypeDocumentDto,
      variables: {rtId: workloadRtId},
      fetchPolicy: 'no-cache',
      errorPolicy: 'none',
      context: {[OCTO_SILENT_ERRORS]: true}
    }));
    const item = result.data?.runtime?.systemCommunicationDeployableWorkload?.items?.find(i => i?.rtId === workloadRtId);
    return workloadKindOf(item?.ckTypeId);
  }

  /**
   * Runs Deploy/Undeploy/Wake on the concrete workload type (the methods are declared on `DeployableWorkload`, the
   * mutations live on each type). A workload whose type cannot be read (not found, or not readable for the caller) is
   * passed to REST for this one call: its answer names the problem as before.
   */
  private async runWorkloadMethod<T>(
    tenantId: string,
    operation: 'deployWorkload' | 'undeployWorkload' | 'wakeWorkload',
    workloadRtId: string,
    workloadCkTypeId: string | undefined,
    toResult: (data: unknown) => T,
    rest: () => Promise<T>
  ): Promise<T> {
    const action = operation === 'deployWorkload' ? 'deploy' : operation === 'undeployWorkload' ? 'undeploy' : 'wake';
    return this.runMethod(tenantId, operation, async () => {
      const kind = await this.workloadKind(workloadRtId, workloadCkTypeId);
      if (!kind) {
        return rest();
      }
      return toResult(await this.mutate(WORKLOAD_DOCUMENTS[kind][action], {rtId: workloadRtId}));
    }, rest);
  }

  // ============================================================================
  // Tenant Feature Toggle — Communication
  // ============================================================================

  /**
   * Enables the Communication feature for a tenant. Installs the
   * `System.Communication` CK model and provisions the required runtime wiring
   * for adapters/deployment sites. Errors propagate to the caller.
   */
  async enableCommunication(tenantId: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/communication/enable`;
    await firstValueFrom(
      this.httpClient.post<void>(uri, null, {observe: 'response'})
    );
  }

  /**
   * Disables the Communication feature for a tenant. Reversible flag flip that
   * removes the trigger schedules and unloads the tenant from the controller;
   * nothing is undeployed. Refused with 409 while deployment sites or workloads of the
   * tenant are still deployed (AB#4255) — the error body names them. The UI
   * must confirm before calling. Errors propagate to the caller.
   */
  async disableCommunication(tenantId: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/communication/disable`;
    await firstValueFrom(
      this.httpClient.post<void>(uri, null, {observe: 'response'})
    );
  }

  // ============================================================================
  // Trigger Deployment
  // ============================================================================

  /**
   * Deploys all data pipeline triggers for a tenant: runs the static CK method
   * `System.Communication/PipelineTrigger.DeployAll-1` and falls back to `POST pipelineTrigger/deploy` where the method
   * is not available (AB#10949, see `runMethod`).
   *
   * @throws CkMethodError on the method path (`PIPELINE_TRIGGERS_DEPLOY_FAILED` with the controller's `message`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async deployTrigger(tenantId: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineTrigger/deploy`;
      await this.runMethod(tenantId, 'deployTrigger', async () => {
        await this.mutate(CommunicationPipelineTriggerDeployAllDocumentDto, {});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {observe: 'response'})
        );
      });
    }
  }

  // ============================================================================
  // Adapter Configuration Deployment
  // ============================================================================

  /**
   * Deploys an adapter configuration update.
   * This triggers the adapter to reload its configuration.
   *
   * Runs the CK method `System.Communication/Adapter.DeployUpdate-1` and falls back to `POST adapter/deployUpdate`
   * where the method is not available (AB#10949, see `runMethod`).
   *
   * @throws CkMethodError on the method path (`ADAPTER_CONFIGURATION_DEPLOY_FAILED` with the controller's `message`,
   *   ...); the `HttpErrorResponse` on the REST path.
   */
  async deployAdapterConfigurationUpdate(
    tenantId: string,
    adapterRtId: string,
    adapterCkTypeId: string
  ): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams()
        .set('adapterRtEntityId', `${adapterCkTypeId}@${adapterRtId}`);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/deployUpdate`;

      await this.runMethod(tenantId, 'deployAdapterConfigurationUpdate', async () => {
        await this.mutate(CommunicationAdapterDeployUpdateDocumentDto, {rtId: adapterRtId});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {params, observe: 'response'})
        );
      });
    }
  }

  // ============================================================================
  // Adapter Resource Metrics
  // ============================================================================

  /**
   * Fetches the controller's in-memory ring buffer of CPU / memory samples for a
   * given adapter. Used by the UI to drive live sparklines. Returns an empty
   * array when the communication services URL is not configured, when the
   * adapter is not currently connected (controller returns 404), or when no
   * sample has been collected yet.
   *
   * Pass `since` for incremental polling — only samples strictly newer than the
   * supplied UTC timestamp are returned, keeping subsequent refreshes light.
   */
  async getAdapterMetrics(
    tenantId: string,
    adapterRtId: string,
    adapterCkTypeId: string,
    since?: Date
  ): Promise<AdapterMetricsSampleDto[]> {
    return (await this.getAdapterMetricsResult(tenantId, adapterRtId, adapterCkTypeId, since)).samples;
  }

  /**
   * Like {@link getAdapterMetrics}, but reports a 404 (adapter not connected / unknown to the
   * controller) as `notFound: true` instead of hiding it, so pollers can back off (AB#5546).
   * Other errors are rethrown.
   */
  async getAdapterMetricsResult(
    tenantId: string,
    adapterRtId: string,
    adapterCkTypeId: string,
    since?: Date
  ): Promise<AdapterMetricsResultDto> {
    if (!this.communicationServicesUrl) {
      return {samples: [], notFound: false};
    }

    const rtEntityId = encodeURIComponent(`${adapterCkTypeId}@${adapterRtId}`);
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/${rtEntityId}/metrics`;
    let params = new HttpParams();
    if (since) {
      params = params.set('since', since.toISOString());
    }

    return firstValueFrom(
      this.httpClient
        .get<AdapterMetricsSampleDto[]>(uri, {params, headers: this.noCacheHeaders})
        .pipe(
          map((samples): AdapterMetricsResultDto => ({samples: samples ?? [], notFound: false})),
          catchError((err: HttpErrorResponse) => {
            // 404 = adapter not connected yet / unknown to the controller;
            // surface as "no samples" so the UI can render an empty state
            // instead of a toast.
            if (err.status === 404) {
              return of({samples: [] as AdapterMetricsSampleDto[], notFound: true});
            }
            return throwError(() => err);
          })
        )
    );
  }

  // ============================================================================
  // Deployment-Site-Level Deployment (System.Communication 4.x)
  // ============================================================================

  /**
   * Deploys a deployment site (`System.Communication/DeploymentSite`, the CK type that was
   * `Pool` before System.Communication 4.x). For Cloud-environment sites, this triggers the
   * central Communication Operator to provision the corresponding `CommunicationPool` CR and
   * broker secret. Edge-environment sites transition state without any operator notification.
   *
   * The method keeps its name (`deployPool`) so callers stay source compatible; the wire contract
   * is the controller's `DeploymentSiteController`:
   * `POST {communicationServices}{tenantId}/v1/deploymentsite/deploy?deploymentSiteRtId=…`.
   * These route and parameter literals are the server's contract, not a naming preference — check
   * any change against the controller's `[Route]` / `[FromQuery]` (AB#5271, AB#5842).
   *
   * Runs the CK method `System.Communication/DeploymentSite.Deploy-1` first and uses that REST route only where the
   * method is not available (AB#10949, see `runMethod`).
   *
   * @param poolRtId runtime id of the deployment site
   * @throws CkMethodError on the method path (`COMMUNICATION_DISABLED`, `DEPLOYMENT_SITE_DEPLOY_FAILED` with the
   *   controller's `message`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deployPool(tenantId: string, poolRtId: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('deploymentSiteRtId', poolRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/deploymentsite/deploy`;

      await this.runMethod(tenantId, 'deployPool', async () => {
        await this.mutate(CommunicationDeploymentSiteDeployDocumentDto, {rtId: poolRtId});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {params, observe: 'response'})
        );
      });
    }
  }

  /**
   * Undeploys a deployment site. For Cloud-environment sites, this notifies the central
   * Communication Operator to remove the `CommunicationPool` CR and broker secret.
   *
   * Wire contract: `POST {communicationServices}{tenantId}/v1/deploymentsite/undeploy?deploymentSiteRtId=…`
   * (see {@link deployPool}); the CK method `System.Communication/DeploymentSite.Undeploy-1` runs first (AB#10949). The
   * method can take up to 120 s (it uninstalls the hosted workloads first); the call resolves only then.
   *
   * @param poolRtId runtime id of the deployment site
   * @throws CkMethodError on the method path (`DEPLOYMENT_SITE_UNDEPLOY_FAILED` with the controller's `message`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async undeployPool(tenantId: string, poolRtId: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('deploymentSiteRtId', poolRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/deploymentsite/undeploy`;

      await this.runMethod(tenantId, 'undeployPool', async () => {
        await this.mutate(CommunicationDeploymentSiteUndeployDocumentDto, {rtId: poolRtId});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {params, observe: 'response'})
        );
      });
    }
  }

  /**
   * Deploys a single workload (Adapter, Application or AdapterPool) via the deployment site that
   * hosts it. Independent of the site's own deploy — the site must already be deployed, but only
   * this workload's helm-install fires.
   *
   * Runs the CK method `Deploy-1` of the workload's type (`System.Communication/DeployableWorkload`, AB#10949, see
   * `runMethod`); where it is not available the wire contract is
   * `POST {communicationServices}{tenantId}/v1/deploymentsite/workloads/deploy?workloadRtId=…`.
   *
   * @param workloadCkTypeId The workload's CK type id when the caller has it; without it the type is read once.
   * @returns The deploy's `warning` (an explicit Helm value overrode a typed CPU or memory setting), on both paths;
   *   `{warning: null}` when there is none or no communication URL is configured.
   * @throws CkMethodError on the method path (`COMMUNICATION_DISABLED`, `WORKLOAD_DEPLOY_FAILED` with the controller's
   *   `message`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deployWorkload(tenantId: string, workloadRtId: string, workloadCkTypeId?: string): Promise<WorkloadDeployOutcome> {
    if (!this.communicationServicesUrl) {
      return {warning: null};
    }
    const params = new HttpParams().set('workloadRtId', workloadRtId);
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/deploymentsite/workloads/deploy`;
    return this.runWorkloadMethod<WorkloadDeployOutcome>(tenantId, 'deployWorkload', workloadRtId, workloadCkTypeId,
      data => ({warning: warningOf(data)}),
      async () => {
        // 204 without a body, 200 with `{ warning }` when an explicit Helm value overrode a typed setting (AB#7428).
        const response = await firstValueFrom(
          this.httpClient.post<{warning?: string | null} | null>(uri, null, {params, observe: 'response'})
        );
        return {warning: response.body?.warning || null};
      });
  }

  /**
   * Returns the named public base domains configured on the Communication
   * Controller instance. Workload editors use the result to populate the
   * hint list / dropdown behind the `{{domain.NAME}}` Hostname template
   * syntax. Read-only; result is identical per tenant on the instance.
   */
  async getDomains(tenantId: string): Promise<DomainConfigurationDto[]> {
    if (!this.communicationServicesUrl) {
      return [];
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/communication/domains`;
    const response = await firstValueFrom(
      this.httpClient.get<DomainConfigurationDto[]>(uri)
    );
    return response ?? [];
  }

  /**
   * Returns every template placeholder a workload can reference in its
   * `hostname`, non-secret `valueOverride.value` or `valuesYaml`. Spans
   * the three families `context.tenantId`, `domain.NAME`, `service.NAME`
   * in one ordered list so the workload editor can offer a single
   * suggestion source. Read-only; result is identical per tenant on the
   * instance.
   */
  async getWorkloadVariables(tenantId: string): Promise<WorkloadVariableDto[]> {
    if (!this.communicationServicesUrl) {
      return [];
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/communication/workload-variables`;
    const response = await firstValueFrom(
      this.httpClient.get<WorkloadVariableDto[]>(uri)
    );
    return response ?? [];
  }

  /**
   * Undeploys a single workload (Adapter, Application or AdapterPool). Triggers a helm-uninstall
   * for the workload only; the hosting deployment site stays deployed.
   *
   * Runs the CK method `Undeploy-1` of the workload's type (AB#10949, see `runMethod`); where it is not available the
   * wire contract is `POST {communicationServices}{tenantId}/v1/deploymentsite/workloads/undeploy?workloadRtId=…`.
   *
   * @param workloadCkTypeId The workload's CK type id when the caller has it; without it the type is read once.
   * @throws CkMethodError on the method path (`WORKLOAD_UNDEPLOY_FAILED` with the controller's `message`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async undeployWorkload(tenantId: string, workloadRtId: string, workloadCkTypeId?: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('workloadRtId', workloadRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/deploymentsite/workloads/undeploy`;

      await this.runWorkloadMethod<void>(tenantId, 'undeployWorkload', workloadRtId, workloadCkTypeId, () => undefined,
        async () => {
          await firstValueFrom(
            this.httpClient.post<void>(uri, null, {params, observe: 'response'})
          );
        });
    }
  }

  /**
   * Reassigns one or more pipelines from their current adapter to a new
   * target adapter (bulk). Each pipeline is moved atomically on the server
   * (Executes-assoc swap in a single transaction); per-pipeline failures
   * are returned in the result list without aborting the batch. When
   * `redeploy=true` is set, the server also re-fires `DeployPipeline` on
   * the target adapter for every successfully moved pipeline — a redeploy
   * failure leaves the move committed and surfaces as a warning in
   * `errorMessage` while `success` stays `true`.
   */
  async movePipelinesToAdapter(
    tenantId: string,
    request: MovePipelinesToAdapterRequestDto
  ): Promise<MovePipelinesToAdapterResponseDto> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipeline/move-to-adapter`;
    return await firstValueFrom(
      this.httpClient.patch<MovePipelinesToAdapterResponseDto>(uri, request)
    );
  }

  /**
   * Encrypts a plaintext value via the controller's at-rest encryption key
   * and returns the sentinel-prefixed ciphertext (`enc:v1:...`). Use this
   * before saving Helm ValueOverride entries flagged IsSecret so the
   * plaintext is never persisted in MongoDB. Already-encrypted values pass
   * through unchanged.
   */
  async encryptValue(tenantId: string, plaintext: string): Promise<string> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/communication/encrypt-value`;
    const response = await firstValueFrom(
      this.httpClient.post<{ciphertext: string}>(uri, {plaintext})
    );
    return response.ciphertext;
  }

  // ============================================================================
  // Pipeline Execution
  // ============================================================================

  /**
   * Executes a data pipeline manually.
   *
   * The optional `pipelineInput` is serialized as the JSON request body and
   * becomes the pipeline's initial DataContext on the adapter side
   * (FromExecutePipelineCommand trigger). Pipelines that were written for an
   * HTTP POST trigger read their payload at `$.body`, so callers mirror that
   * shape by passing `{ body: <document> }`. Omitting it preserves the
   * classic empty-context execution.
   *
   * Runs the CK method `System.Communication/Pipeline.Execute-1` (the input is a sensitive parameter: it travels only in
   * the GraphQL variables, serialized exactly like the REST body) and falls back to `POST pipeline/execute` where the
   * method is not available (AB#10949, see `runMethod`). Both paths resolve once the execution has started; the method
   * path returns `id` and `dateTime` of the started execution.
   *
   * @throws CkMethodError on the method path (`PIPELINE_EXECUTION_START_FAILED` with the controller's `message`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async executePipeline(
    tenantId: string,
    pipelineRtId: string,
    pipelineInput: unknown = null
  ): Promise<PipelineExecutionDataDto | null> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('pipelineRtId', pipelineRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipeline/execute`;

      return this.runMethod(tenantId, 'executePipeline', async () => {
        // The REST body as HttpClient sends it: a string as is, anything else as JSON, nothing for null.
        const input = pipelineInput === null || pipelineInput === undefined
          ? null
          : typeof pipelineInput === 'string' ? pipelineInput : JSON.stringify(pipelineInput);
        const data = await this.mutate<CommunicationPipelineExecuteMutationDto>(CommunicationPipelineExecuteDocumentDto,
          {rtId: pipelineRtId, input: input === null ? null : {input}});
        const started = data?.runtime?.systemCommunicationPipelines?.execute?.result;
        return started ? {id: started.executionId, dateTime: new Date(started.startedAt)} : null;
      }, async () => {
        const response = await firstValueFrom(
          this.httpClient.post<PipelineExecutionDataDto>(uri, pipelineInput, {
            params,
            observe: 'response'
          })
        );
        return response.body;
      });
    }
    return null;
  }

  // ============================================================================
  // Pipeline Deployment
  // ============================================================================

  /**
   * Deploys a pipeline definition to an adapter.
   *
   * Runs the CK method `System.Communication/Pipeline.Deploy-1` with `adapterRtId` and the definition (a sensitive
   * parameter, only in the GraphQL variables; `null` or empty deploys the stored definition, as the empty REST body
   * does) and falls back to `POST pipeline/deploy` where the method is not available (AB#10949, see `runMethod`).
   *
   * @throws CkMethodError on the method path (`PIPELINE_ADAPTER_NOT_ASSIGNED`, `PIPELINE_DEPLOY_REJECTED`,
   *   `PIPELINE_DEPLOY_FAILED` with the controller's `message`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deployPipelineDefinition(
    tenantId: string,
    adapterRtId: string,
    adapterCkTypeId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string,
    pipelineDefinition: string | null
  ): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams()
        .set('pipelineRtEntityId', `${pipelineCkTypeId}@${pipelineRtId}`)
        .set('adapterRtEntityId', `${adapterCkTypeId}@${adapterRtId}`)
        .set('Content-Type', 'text/yaml');

      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipeline/deploy`;

      await this.runMethod(tenantId, 'deployPipelineDefinition', async () => {
        await this.mutate(CommunicationPipelineDeployDocumentDto, {
          rtId: pipelineRtId,
          input: {adapterRtId, pipelineDefinition: pipelineDefinition || null}
        });
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, pipelineDefinition, {
            params,
            observe: 'response'
          })
        );
      });
    }
  }

  /**
   * Wakes an on-demand workload that has scaled to zero (`POST
   * /adapter/{workloadRtId}/wake`, OctoMesh AB#4918).
   *
   * Safe to call in any state: the controller no-ops for a workload that is
   * AlwaysOn, already running, or on a tenant without scale-to-zero — it only
   * stamps the activity that keeps the idle watchdog from hibernating it. So the
   * caller does not have to know the lifecycle state to offer the action.
   *
   * **Resolves only once the workload is ready**, which can take the controller's
   * full wake budget (default 60s) — that wait is the point of the call, so show
   * progress rather than a spinner that looks stuck. Rejects with 400 when the
   * wake fails or exceeds the budget; the deployment is then left scaled up for
   * diagnosis and a retry is reasonable.
   *
   * Runs the CK method `Wake-1` of the workload's type (`DeployableWorkload`, AB#10949, see `runMethod`) and falls back
   * to the REST route where the method is not available.
   *
   * @param workloadCkTypeId The workload's CK type id when the caller has it; without it the type is read once.
   * @throws CkMethodError on the method path (`WORKLOAD_WAKE_FAILED` with the controller's `message`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async wakeWorkload(tenantId: string, workloadRtId: string, workloadCkTypeId?: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      return;
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/${workloadRtId}/wake`;
    await this.runWorkloadMethod<void>(tenantId, 'wakeWorkload', workloadRtId, workloadCkTypeId, () => undefined,
      async () => {
        await firstValueFrom(this.httpClient.post<void>(uri, null));
      });
  }

  /**
   * Rotates the client secret of an adapter's pipeline service account (`POST
   * /adapter/{adapterRtId}/serviceAccount/rotateSecret`, OctoMesh AB#5032).
   *
   * The route takes the **plain runtime object id**, not a composite
   * `RtEntityId` like the adapter read endpoints: `Adapter` is polymorphic, so
   * the controller resolves it through the tenant's adapter list.
   *
   * The old secret is invalid the moment this resolves, while a running adapter
   * keeps presenting it until its pipelines are redeployed — the credentials are
   * frozen into the pipeline's `GlobalConfiguration` at registration time. That
   * is what `requiresPipelineRedeploy` and `message` in the result are for; a
   * caller that reduces this to a "done" toast leaves the adapter broken with
   * nothing on screen saying why.
   *
   * Unlike {@link wakeWorkload} this throws rather than no-opping when the
   * communication services URL is missing, and never substitutes a default
   * result: an undescribable rotation reported as success would tell the user
   * "nothing left to do" about a secret that was in fact replaced.
   *
   * Rotation is deliberately not doable from a blueprint — the secret attribute
   * is runtime state, so a blueprint import cannot change a live secret. This
   * call (and `octo-cli`'s `RotateAdapterServiceAccountSecret`) is the supported
   * path.
   *
   * Runs the CK method `System.Communication/Adapter.RotateServiceAccountSecret-1` (the result carries no secret either)
   * and falls back to the REST route where the method is not available (AB#10949, see `runMethod`). The method is not
   * idempotent; a method answer without a result is reported as an error, never as a default result.
   *
   * @throws CkMethodError on the method path (`SERVICE_ACCOUNT_ROTATION_FAILED`, ...); the `HttpErrorResponse` on the
   *   REST path.
   */
  async rotateAdapterServiceAccountSecret(
    tenantId: string,
    adapterRtId: string
  ): Promise<RotateServiceAccountSecretResultDto> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/${adapterRtId}/serviceAccount/rotateSecret`;
    return this.runMethod(tenantId, 'rotateAdapterServiceAccountSecret', async () => {
      const data = await this.mutate<CommunicationAdapterRotateServiceAccountSecretMutationDto>(
        CommunicationAdapterRotateServiceAccountSecretDocumentDto, {rtId: adapterRtId});
      const result = data?.runtime?.systemCommunicationAdapters?.rotateServiceAccountSecret?.result;
      if (!result) {
        throw new Error(this.t('rotationWithoutResult'));
      }
      return {
        clientId: result.clientId,
        configurationWellKnownName: result.configurationWellKnownName,
        wasCreated: result.wasCreated,
        requiresPipelineRedeploy: result.requiresPipelineRedeploy,
        message: result.message
      };
    }, async () => firstValueFrom(
      this.httpClient.post<RotateServiceAccountSecretResultDto>(uri, null)
    ));
  }

  /**
   * Rotates the client secret of a `ServiceAccountConfiguration` (`POST
   * /serviceAccount/{configurationRtId}/rotateSecret`, OctoMesh AB#5111) — the
   * configuration-bound variant of {@link rotateAdapterServiceAccountSecret} with the same core
   * logic and result: an adapter-owned configuration is rotated through its adapter server-side,
   * a standalone (declared) one directly. Roles are never touched.
   *
   * Same contract as the adapter-bound call: the result carries **no secret**, the old secret is
   * invalid once this resolves, and the pipelines / data flows using the account keep presenting
   * it until they are redeployed (`requiresPipelineRedeploy`, `message`). Throws when the
   * communication services URL is missing or the controller refuses (the error text says that
   * the previous secret remains in effect).
   */
  async rotateServiceAccountConfigurationSecret(
    tenantId: string,
    configurationRtId: string
  ): Promise<RotateServiceAccountSecretResultDto> {
    if (!this.communicationServicesUrl) {
      throw new Error('Communication services URL is not configured'); // i18n-raw-ok: host misconfiguration
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/serviceAccount/${configurationRtId}/rotateSecret`;
    return await firstValueFrom(
      this.httpClient.post<RotateServiceAccountSecretResultDto>(uri, null)
    );
  }

  /**
   * Enables or disables debug capture for a pipeline via the dedicated debug
   * endpoint (`PATCH /pipeline/{id}/debug`). This is the ONLY way debug capture
   * is toggled (AB#4364): deploying a pipeline pushes the persisted flag as-is
   * and never changes it. The endpoint persists the flag exactly as requested
   * and re-pushes the running adapter, so both enable and disable take effect
   * immediately. `appliedToRunningAdapter` is false when the owning adapter is
   * offline (the flag is still persisted and applies on the next deploy).
   */
  async setPipelineDebugging(
    tenantId: string,
    pipelineRtId: string,
    enabled: boolean
  ): Promise<SetPipelineDebugResultDto | null> {
    if (!this.communicationServicesUrl) {
      return null;
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipeline/${pipelineRtId}/debug`;
    return await firstValueFrom(
      this.httpClient.patch<SetPipelineDebugResultDto>(uri, {enabled})
    );
  }

  /**
   * Deploys a data flow: runs the CK method `System.Communication/DataFlow.Deploy-1` and falls back to
   * `POST dataFlow/deploy` where the method is not available (AB#10949, see `runMethod`). The method can take up to
   * 300 s (it wakes and pushes every adapter of the flow); the call resolves only then.
   *
   * @throws CkMethodError on the method path (`DATA_FLOW_DEPLOY_FAILED` with the controller's `message`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async deployDataFlow(tenantId: string, dataFlowRtId: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('dataFlowRtId', dataFlowRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/dataFlow/deploy`;

      await this.runMethod(tenantId, 'deployDataFlow', async () => {
        await this.mutate(CommunicationDataFlowDeployDocumentDto, {rtId: dataFlowRtId});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {params, observe: 'response'})
        );
      });
    }
  }

  /**
   * Undeploys a data flow: runs the CK method `System.Communication/DataFlow.Undeploy-1` and falls back to
   * `POST dataFlow/undeploy` where the method is not available (AB#10949, see `runMethod`); up to 300 s like the deploy.
   *
   * @throws CkMethodError on the method path (`DATA_FLOW_UNDEPLOY_FAILED` with the controller's `message`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async undeployDataFlow(tenantId: string, dataFlowRtId: string): Promise<void> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams().set('dataFlowRtId', dataFlowRtId);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/dataFlow/undeploy`;

      await this.runMethod(tenantId, 'undeployDataFlow', async () => {
        await this.mutate(CommunicationDataFlowUndeployDocumentDto, {rtId: dataFlowRtId});
      }, async () => {
        await firstValueFrom(
          this.httpClient.post<void>(uri, null, {params, observe: 'response'})
        );
      });
    }
  }

  /**
   * Deploys a notification subscription: its recipients start getting mails on their
   * schedules, and the notification engine is deployed if it is not yet.
   */
  async deployNotificationSubscription(tenantId: string, subscriptionRtId: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      return;
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/notifications/subscriptions/${subscriptionRtId}/deploy`;
    await firstValueFrom(this.httpClient.post<void>(uri, null));
  }

  /**
   * Undeploys a notification subscription; its preferences are kept.
   */
  async undeployNotificationSubscription(tenantId: string, subscriptionRtId: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      return;
    }
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/notifications/subscriptions/${subscriptionRtId}/undeploy`;
    await firstValueFrom(this.httpClient.post<void>(uri, null));
  }

  /**
   * Brings the notification schedule in line after a preference was saved or deleted: only that
   * preference when its rtId is given, otherwise the whole tenant schedule.
   */
  async syncNotificationSchedule(tenantId: string, preferenceRtId?: string): Promise<void> {
    if (!this.communicationServicesUrl) {
      return;
    }
    const params = preferenceRtId ? new HttpParams().set('preferenceRtId', preferenceRtId) : undefined;
    const uri = `${this.communicationServicesUrl}${tenantId}/v1/notifications/schedule/sync`;
    await firstValueFrom(this.httpClient.post<void>(uri, null, { params }));
  }

  /**
   * Gets the deployment status of a pipeline.
   */
  async getPipelineStatus(
    tenantId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string
  ): Promise<DeploymentResultDto | null> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams()
        .set('pipelineRtEntityId', `${pipelineCkTypeId}@${pipelineRtId}`);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipeline/status`;

      return await firstValueFrom(
        this.httpClient.get<DeploymentResultDto>(uri, {params}).pipe(
          catchError((error: HttpErrorResponse) => {
            if (error.status === 404) {
              return throwError(() => new Error(this.t('pipelineStatusNotFound')));
            }
            return throwError(() => new Error(this.t('pipelineStatusFailed')));
          })
        )
      );
    }
    return null;
  }

  // ============================================================================
  // Node Descriptors
  // ============================================================================

  /**
   * Gets all node descriptors from all connected adapters.
   * Each descriptor contains the node name, version, category, and configuration schema.
   */
  async getNodeDescriptors(tenantId: string): Promise<NodeDescriptorDto[]> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/nodes`;
      try {
        return await firstValueFrom(
          this.httpClient.get<NodeDescriptorDto[]>(uri)
        );
      } catch {
        return [];
      }
    }
    return [];
  }

  // ============================================================================
  // Pipeline Definition Parsing
  // ============================================================================

  /**
   * Parses a YAML pipeline definition on the backend and returns the properties
   * of a specific node instance identified by type and occurrence index.
   */
  async parseNodeProperties(
    tenantId: string,
    definition: string,
    nodeType: string,
    nodeIndex: number
  ): Promise<PipelineNodePropertiesDto | null> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDefinition/parse-node`;
      try {
        return await firstValueFrom(
          this.httpClient.post<PipelineNodePropertiesDto>(uri, {definition, nodeType, nodeIndex})
        );
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Updates the properties of a specific node in a YAML pipeline definition.
   * Sends the current YAML, node identifier, and new property values to the backend,
   * which returns the updated YAML string.
   */
  async updateNodeProperties(
    tenantId: string,
    definition: string,
    nodeType: string,
    nodeIndex: number,
    properties: Record<string, unknown>
  ): Promise<string | null> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDefinition/update-node`;
      try {
        return await firstValueFrom(
          this.httpClient.put(uri, {definition, nodeType, nodeIndex, properties}, {responseType: 'text'})
        );
      } catch {
        return null;
      }
    }
    return null;
  }

  // ============================================================================
  // Pipeline Schema
  // ============================================================================

  /**
   * Gets the JSON Schema for a pipeline adapter.
   * Returns null if no schema is available (404).
   */
  async getPipelineSchema(
    tenantId: string,
    adapterRtId: string,
    adapterCkTypeId: string
  ): Promise<Record<string, unknown> | null> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams()
        .set('adapterRtEntityId', `${adapterCkTypeId}@${adapterRtId}`);
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/adapter/pipeline-schema`;

      return await firstValueFrom(
        this.httpClient.get<Record<string, unknown>>(uri, {params}).pipe(
          catchError((error: HttpErrorResponse) => {
            if (error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          })
        )
      );
    }
    return null;
  }

  // ============================================================================
  // Pipeline Debugging
  // ============================================================================

  /**
   * Gets pipeline execution history.
   * Returns empty array if no executions found (404).
   * `optional: true` marks the read as optional (`MM_OPTIONAL_REQUEST`): a failure at network level does not raise
   * the host's "backend not reachable" handling; the error is still thrown for the caller. The same holds for the
   * other pipeline debug reads.
   */
  async getPipelineExecutions(
    tenantId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string,
    skip: number,
    take: number,
    options?: PipelineDebugRequestOptions
  ): Promise<PipelineExecutionDataDto[]> {
    if (this.communicationServicesUrl) {
      const params = new HttpParams()
        .set('skip', skip.toString())
        .set('take', take.toString());
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDebug/${encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`)}`;

      return await firstValueFrom(
        this.httpClient.get<PipelineExecutionDataDto[]>(uri, {params, headers: this.noCacheHeaders, context: debugRequestContext(options)}).pipe(
          catchError((error: HttpErrorResponse) => {
            // 404 means no executions found - return empty array
            if (error.status === 404) {
              return of([]);
            }
            return throwError(() => error);
          })
        )
      );
    }
    return [];
  }

  /**
   * Gets the latest pipeline execution.
   * Returns null if no executions found (404).
   */
  async getLatestPipelineExecution(
    tenantId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string,
    options?: PipelineDebugRequestOptions
  ): Promise<PipelineExecutionDataDto | null> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDebug/${encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`)}/latest`;

      return await firstValueFrom(
        this.httpClient.get<PipelineExecutionDataDto | null>(uri, {headers: this.noCacheHeaders, context: debugRequestContext(options)}).pipe(
          catchError((error: HttpErrorResponse) => {
            // 404 means no executions found - return null
            if (error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          })
        )
      );
    }
    return null;
  }

  /**
   * Gets debug point nodes for a pipeline execution.
   * Returns null if execution not found (404).
   */
  async getPipelineExecutionDebugPointNodes(
    tenantId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string,
    pipelineExecutionId: string,
    options?: PipelineDebugRequestOptions
  ): Promise<DebugPointNode[] | null> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDebug/${encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`)}/${pipelineExecutionId}`;

      return await firstValueFrom(
        this.httpClient.get<DebugPointNode[]>(uri, {headers: this.noCacheHeaders, context: debugRequestContext(options)}).pipe(
          catchError((error: HttpErrorResponse) => {
            // 404 means execution not found - return null
            if (error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          })
        )
      );
    }
    return null;
  }

  /**
   * Gets data captured at a specific debug point.
   * Returns null if debug point not found (404).
   */
  async getDebugPoint(
    tenantId: string,
    pipelineRtId: string,
    pipelineCkTypeId: string,
    pipelineExecutionId: string,
    nodeId: string,
    options?: PipelineDebugRequestOptions
  ): Promise<DebugPointDataDto | null> {
    if (this.communicationServicesUrl) {
      const uri = `${this.communicationServicesUrl}${tenantId}/v1/pipelineDebug/${encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`)}/${pipelineExecutionId}/${encodeURIComponent(nodeId)}`;

      return await firstValueFrom(
        this.httpClient.get<DebugPointDataDto>(uri, {headers: this.noCacheHeaders, context: debugRequestContext(options)}).pipe(
          catchError((error: HttpErrorResponse) => {
            // 404 means debug point not found - return null
            if (error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          })
        )
      );
    }
    return null;
  }
}
