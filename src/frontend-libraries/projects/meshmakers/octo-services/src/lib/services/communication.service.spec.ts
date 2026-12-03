import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { CommunicationService } from './communication.service';
import { CONFIGURATION_SERVICE, IConfigurationService } from './configuration.service';
import { AddInConfiguration } from '../shared/addInConfiguration';
import { DeploymentState } from '../shared/communicationDtos';
import { MM_OPTIONAL_REQUEST } from '@meshmakers/shared-services';

describe('CommunicationService', () => {
  let service: CommunicationService;
  let httpMock: HttpTestingController;
  let mockConfigService: MockedObject<IConfigurationService>;

  const mockConfig: AddInConfiguration = {
    communicationServices: 'https://api.example.com/communication/',
    assetServices: 'https://api.example.com/asset/',
    botServices: 'https://api.example.com/bot/',
    meshAdapterUrl: '',
    aiServices: '',
    reportingServices: 'https://api.example.com/reporting/',
    crateDbAdminUrl: '',
    issuer: '',
    grafanaUrl: '',
    systemTenantId: 'system',
    clientId: 'test-client',
    redirectUri: '',
    postLogoutRedirectUri: ''
  };

  const tenantId = 'test-tenant';

  beforeEach(() => {
    mockConfigService = {
      config: mockConfig
    } as unknown as MockedObject<IConfigurationService>;

    TestBed.configureTestingModule({
      providers: [
        CommunicationService,
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: CONFIGURATION_SERVICE, useValue: mockConfigService }
      ]
    });

    service = TestBed.inject(CommunicationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('enableCommunication', () => {
    it('should POST the tenant-scoped enable endpoint', async () => {
      const promise = service.enableCommunication(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/communication/enable`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush(null);

      await promise;
    });

    it('should propagate errors', async () => {
      const promise = service.enableCommunication(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/communication/enable`);
      req.flush({ errorMessage: 'boom' }, { status: 500, statusText: 'Server Error' });

      await expect(promise).rejects.toThrow();
    });
  });

  describe('disableCommunication', () => {
    it('should POST the tenant-scoped disable endpoint', async () => {
      const promise = service.disableCommunication(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/communication/disable`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush(null);

      await promise;
    });

    it('should propagate errors', async () => {
      const promise = service.disableCommunication(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/communication/disable`);
      req.flush({ errorMessage: 'boom' }, { status: 500, statusText: 'Server Error' });

      await expect(promise).rejects.toThrow();
    });
  });

  describe('notification subscriptions', () => {
    const subscriptionRtId = '670000000000000000009000';

    it('should POST the subscription deploy endpoint', async () => {
      const promise = service.deployNotificationSubscription(tenantId, subscriptionRtId);

      const req = httpMock.expectOne(
        `${mockConfig.communicationServices}${tenantId}/v1/notifications/subscriptions/${subscriptionRtId}/deploy`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });

    it('should POST the subscription undeploy endpoint', async () => {
      const promise = service.undeployNotificationSubscription(tenantId, subscriptionRtId);

      const req = httpMock.expectOne(
        `${mockConfig.communicationServices}${tenantId}/v1/notifications/subscriptions/${subscriptionRtId}/undeploy`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });

    it('should POST the schedule sync endpoint', async () => {
      const promise = service.syncNotificationSchedule(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/notifications/schedule/sync`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });

    it('should sync only one preference when its rtId is given', async () => {
      const promise = service.syncNotificationSchedule(tenantId, 'pref-1');

      const req = httpMock.expectOne(
        `${mockConfig.communicationServices}${tenantId}/v1/notifications/schedule/sync?preferenceRtId=pref-1`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });
  });

  describe('deployTrigger', () => {
    it('should call the correct endpoint', async () => {
      const promise = service.deployTrigger(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/pipelineTrigger/deploy`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });
  });

  describe('deployAdapterConfigurationUpdate', () => {
    it('should call the correct endpoint with rtEntityId param', async () => {
      const adapterRtId = 'adapter-123';
      const adapterCkTypeId = 'System.Communication/Adapter';

      const promise = service.deployAdapterConfigurationUpdate(tenantId, adapterRtId, adapterCkTypeId);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/adapter/deployUpdate` &&
                request.params.get('adapterRtEntityId') === `${adapterCkTypeId}@${adapterRtId}`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });
  });

  // These URL and query-parameter literals are the CONTROLLER's contract (DeploymentSiteController
  // on System.Communication 4.x), not our naming preference: the method names keep "Pool" for
  // source compatibility, the wire does not. AB#5271 shipped a 404 because this suite asserted the
  // old spelling and stayed green — check a change here against the controller's [Route] and
  // [FromQuery] names, never against what reads nicer (AB#5842).
  describe('deployPool', () => {
    it('posts to the deployment-site route with deploymentSiteRtId', async () => {
      const siteRtId = 'site-123';

      const promise = service.deployPool(tenantId, siteRtId);

      const req = httpMock.expectOne(request =>
        request.url === `${mockConfig.communicationServices}${tenantId}/v1/deploymentsite/deploy`);
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('deploymentSiteRtId')).toBe(siteRtId);
      expect(req.request.params.has('poolRtId')).toBe(false);
      expect(req.request.params.keys()).toEqual(['deploymentSiteRtId']);
      req.flush(null);

      await promise;
    });

    it('does not call the server without a communication services URL', async () => {
      (mockConfigService as unknown as { config: AddInConfiguration }).config = { ...mockConfig, communicationServices: '' };

      await service.deployPool(tenantId, 'site-123');

      httpMock.expectNone(() => true);
    });
  });

  describe('undeployPool', () => {
    it('posts to the deployment-site route with deploymentSiteRtId', async () => {
      const siteRtId = 'site-123';

      const promise = service.undeployPool(tenantId, siteRtId);

      const req = httpMock.expectOne(request =>
        request.url === `${mockConfig.communicationServices}${tenantId}/v1/deploymentsite/undeploy`);
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('deploymentSiteRtId')).toBe(siteRtId);
      expect(req.request.params.keys()).toEqual(['deploymentSiteRtId']);
      req.flush(null);

      await promise;
    });
  });

  describe('deployWorkload', () => {
    it('posts to the deployment-site workload route with workloadRtId', async () => {
      const workloadRtId = 'workload-123';

      const promise = service.deployWorkload(tenantId, workloadRtId);

      const req = httpMock.expectOne(request =>
        request.url === `${mockConfig.communicationServices}${tenantId}/v1/deploymentsite/workloads/deploy`);
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('workloadRtId')).toBe(workloadRtId);
      expect(req.request.params.keys()).toEqual(['workloadRtId']);
      req.flush(null);

      await promise;
    });
  });

  describe('undeployWorkload', () => {
    it('posts to the deployment-site workload route with workloadRtId', async () => {
      const workloadRtId = 'workload-123';

      const promise = service.undeployWorkload(tenantId, workloadRtId);

      const req = httpMock.expectOne(request =>
        request.url === `${mockConfig.communicationServices}${tenantId}/v1/deploymentsite/workloads/undeploy`);
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('workloadRtId')).toBe(workloadRtId);
      expect(req.request.params.keys()).toEqual(['workloadRtId']);
      req.flush(null);

      await promise;
    });
  });

  describe('executePipeline', () => {
    it('should return pipeline execution data', async () => {
      const pipelineRtId = 'pipeline-123';
      const expectedResult = { id: 'exec-1', dateTime: new Date() };

      const promise = service.executePipeline(tenantId, pipelineRtId);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/pipeline/execute` &&
                request.params.get('pipelineRtId') === pipelineRtId);
      expect(req.request.method).toBe('POST');
      req.flush(expectedResult);

      const result = await promise;
      expect(result?.id).toBe('exec-1');
    });
  });

  describe('setPipelineDebugging', () => {
    it('PATCHes the dedicated debug endpoint with the enabled flag', async () => {
      const pipelineRtId = 'pipeline-123';

      const promise = service.setPipelineDebugging(tenantId, pipelineRtId, false);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/pipeline/${pipelineRtId}/debug`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ enabled: false });
      req.flush({ enabled: false, appliedToRunningAdapter: true });

      const result = await promise;
      expect(result?.enabled).toBe(false);
      expect(result?.appliedToRunningAdapter).toBe(true);
    });
  });

  describe('wakeWorkload', () => {
    it('POSTs to the wake endpoint of the workload', async () => {
      const workloadRtId = 'workload-123';

      const promise = service.wakeWorkload(tenantId, workloadRtId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${workloadRtId}/wake`);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });

    it('rejects when the wake fails so the caller can tell the user', async () => {
      const promise = service.wakeWorkload(tenantId, 'workload-123');

      httpMock
        .expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/workload-123/wake`)
        .flush('Wake timed out', { status: 400, statusText: 'Bad Request' });

      await expect(promise).rejects.toThrow();
    });
  });

  describe('rotateServiceAccountConfigurationSecret', () => {
    const configurationRtId = '65d5c447b420da3fb12381cd';
    const rotateUri =
      `${mockConfig.communicationServices}${tenantId}/v1/serviceAccount/${configurationRtId}/rotateSecret`;

    it('POSTs the configuration-bound route (AB#5111) and returns the controller result', async () => {
      const promise = service.rotateServiceAccountConfigurationSecret(tenantId, configurationRtId);

      const req = httpMock.expectOne(rotateUri);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush({
        clientId: 'pipeline-svc-standalone',
        configurationWellKnownName: 'ReportingSA',
        wasCreated: false,
        requiresPipelineRedeploy: true,
        message: 'The client secret ... was rotated. Redeploy the pipelines / data flows.'
      });

      const result = await promise;
      expect(result.clientId).toBe('pipeline-svc-standalone');
      expect(result.requiresPipelineRedeploy).toBe(true);
    });

    it('rejects when the controller refuses the rotation', async () => {
      const promise = service.rotateServiceAccountConfigurationSecret(tenantId, configurationRtId);

      httpMock.expectOne(rotateUri).flush(
        { errorMessage: 'Rotating the pipeline service account secret failed: x. The previous secret remains in effect.' },
        { status: 400, statusText: 'Bad Request' }
      );

      await expect(promise).rejects.toBeTruthy();
    });
  });

  describe('rotateAdapterServiceAccountSecret', () => {
    const adapterRtId = '65d5c447b420da3fb12381bc';
    const rotateUri =
      `${mockConfig.communicationServices}${tenantId}/v1/adapter/${adapterRtId}/serviceAccount/rotateSecret`;

    it('POSTs the plain runtime id route and returns the controller result', async () => {
      const promise = service.rotateAdapterServiceAccountSecret(tenantId, adapterRtId);

      const req = httpMock.expectOne(rotateUri);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush({
        clientId: 'pipeline-svc-adapter-1',
        configurationWellKnownName: 'PipelineServiceAccount.adapter-1',
        wasCreated: false,
        requiresPipelineRedeploy: true,
        message: 'The client secret ... was rotated. Redeploy the pipelines / data flows.'
      });

      const result = await promise;
      expect(result.clientId).toBe('pipeline-svc-adapter-1');
      expect(result.configurationWellKnownName).toBe('PipelineServiceAccount.adapter-1');
      expect(result.wasCreated).toBe(false);
      expect(result.requiresPipelineRedeploy).toBe(true);
    });

    it('carries no secret — the contract has exactly the five documented fields', async () => {
      const promise = service.rotateAdapterServiceAccountSecret(tenantId, adapterRtId);

      httpMock.expectOne(rotateUri).flush({
        clientId: 'pipeline-svc-adapter-1',
        configurationWellKnownName: 'PipelineServiceAccount.adapter-1',
        wasCreated: true,
        requiresPipelineRedeploy: false,
        message: 'Adapter had no pipeline service account; one was provisioned instead.'
      });

      const result = await promise;
      // Mirrors the server-side and SDK contract tests: the plaintext lives in the
      // ServiceAccountConfiguration entity and the identity client's hash only.
      expect(Object.keys(result).sort()).toEqual([
        'clientId', 'configurationWellKnownName', 'message', 'requiresPipelineRedeploy', 'wasCreated'
      ]);
      expect(JSON.stringify(result)).not.toContain('secret');
    });

    it('rejects when the controller refuses the rotation', async () => {
      const promise = service.rotateAdapterServiceAccountSecret(tenantId, adapterRtId);

      httpMock
        .expectOne(rotateUri)
        .flush({errorMessage: 'Adapter not found'}, {status: 404, statusText: 'Not Found'});

      await expect(promise).rejects.toThrow();
    });

    it('throws instead of silently doing nothing when the service URL is unconfigured', async () => {
      // A silent no-op would read as "rotated" to the caller — for a mutating
      // call the absent configuration has to surface. Same TestBed-rebuild
      // pattern the getWorkloadVariables spec uses.
      const emptyConfigService = {
        config: {...mockConfig, communicationServices: ''}
      } as unknown as MockedObject<IConfigurationService>;
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          CommunicationService,
          provideHttpClient(withXhr()),
          provideHttpClientTesting(),
          {provide: CONFIGURATION_SERVICE, useValue: emptyConfigService}
        ]
      });
      const localService = TestBed.inject(CommunicationService);
      const localHttp = TestBed.inject(HttpTestingController);

      await expect(localService.rotateAdapterServiceAccountSecret(tenantId, adapterRtId))
        .rejects.toThrow();
      localHttp.expectNone(() => true);
      localHttp.verify();
    });
  });

  describe('deployDataFlow', () => {
    it('should call the correct endpoint', async () => {
      const dataFlowRtId = 'pipeline-123';

      const promise = service.deployDataFlow(tenantId, dataFlowRtId);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/dataFlow/deploy` &&
                request.params.get('dataFlowRtId') === dataFlowRtId);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });
  });

  describe('undeployDataFlow', () => {
    it('should call the correct endpoint', async () => {
      const dataFlowRtId = 'pipeline-123';

      const promise = service.undeployDataFlow(tenantId, dataFlowRtId);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/dataFlow/undeploy` &&
                request.params.get('dataFlowRtId') === dataFlowRtId);
      expect(req.request.method).toBe('POST');
      req.flush(null);

      await promise;
    });
  });

  describe('getPipelineStatus', () => {
    it('should return deployment result', async () => {
      const pipelineRtId = 'pipeline-123';
      const pipelineCkTypeId = 'System.Communication/DataFlow';
      const expectedResult = {
        pipelineRtEntityId: `${pipelineCkTypeId}@${pipelineRtId}`,
        state: DeploymentState.Success,
        stateMessages: null
      };

      const promise = service.getPipelineStatus(tenantId, pipelineRtId, pipelineCkTypeId);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/pipeline/status` &&
                request.params.get('pipelineRtEntityId') === `${pipelineCkTypeId}@${pipelineRtId}`);
      expect(req.request.method).toBe('GET');
      req.flush(expectedResult);

      const result = await promise;
      expect(result?.state).toBe(DeploymentState.Success);
    });
  });

  describe('getPipelineExecutions', () => {
    it('should return pipeline execution history', async () => {
      const pipelineRtId = 'pipeline-123';
      const pipelineCkTypeId = 'System.Communication/DataFlow';
      const expectedResult = [
        { id: 'exec-1', dateTime: new Date() },
        { id: 'exec-2', dateTime: new Date() }
      ];

      const promise = service.getPipelineExecutions(tenantId, pipelineRtId, pipelineCkTypeId, 0, 10);

      const encodedEntityId = encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`);
      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/pipelineDebug/${encodedEntityId}` &&
                request.params.get('skip') === '0' &&
                request.params.get('take') === '10');
      expect(req.request.method).toBe('GET');
      req.flush(expectedResult);

      const result = await promise;
      expect(result.length).toBe(2);
    });
  });

  describe('getLatestPipelineExecution', () => {
    it('should return the latest execution', async () => {
      const pipelineRtId = 'pipeline-123';
      const pipelineCkTypeId = 'System.Communication/DataFlow';
      const expectedResult = { id: 'exec-latest', dateTime: new Date() };

      const promise = service.getLatestPipelineExecution(tenantId, pipelineRtId, pipelineCkTypeId);

      const encodedEntityId = encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`);
      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/pipelineDebug/${encodedEntityId}/latest`);
      expect(req.request.method).toBe('GET');
      req.flush(expectedResult);

      const result = await promise;
      expect(result?.id).toBe('exec-latest');
    });
  });

  describe('pipeline debug reads as optional requests', () => {
    const pipelineRtId = 'pipeline-123';
    const pipelineCkTypeId = 'System.Communication/Pipeline';
    const debugUrl = `${mockConfig.communicationServices}${tenantId}/v1/pipelineDebug/${encodeURIComponent(`${pipelineCkTypeId}@${pipelineRtId}`)}`;

    const reads: [string, (optional?: { optional?: boolean }) => Promise<unknown>, string, object | null][] = [
      ['getPipelineExecutions', o => service.getPipelineExecutions(tenantId, pipelineRtId, pipelineCkTypeId, 0, 20, o), debugUrl, []],
      ['getLatestPipelineExecution', o => service.getLatestPipelineExecution(tenantId, pipelineRtId, pipelineCkTypeId, o), `${debugUrl}/latest`, null],
      ['getPipelineExecutionDebugPointNodes', o => service.getPipelineExecutionDebugPointNodes(tenantId, pipelineRtId, pipelineCkTypeId, 'exec-1', o), `${debugUrl}/exec-1`, []],
      ['getDebugPoint', o => service.getDebugPoint(tenantId, pipelineRtId, pipelineCkTypeId, 'exec-1', 'node-1', o), `${debugUrl}/exec-1/node-1`, null]
    ];

    for (const [name, call, url, body] of reads) {
      it(`${name} marks the request optional when asked to`, async () => {
        const promise = call({ optional: true });

        const req = httpMock.expectOne(r => r.url === url);
        expect(req.request.context.get(MM_OPTIONAL_REQUEST)).toBe(true);
        req.flush(body);
        await promise;
      });

      it(`${name} sends a normal request by default`, async () => {
        const promise = call();

        const req = httpMock.expectOne(r => r.url === url);
        expect(req.request.context.get(MM_OPTIONAL_REQUEST)).toBe(false);
        req.flush(body);
        await promise;
      });

      it(`${name} still rejects a failed optional request`, async () => {
        const promise = call({ optional: true });

        httpMock.expectOne(r => r.url === url).error(new ProgressEvent('error'), { status: 0 });
        await expect(promise).rejects.toMatchObject({ status: 0 });
      });
    }
  });

  describe('when communicationServices is not configured', () => {
    beforeEach(() => {
      Object.defineProperty(mockConfigService, 'config', {
        get: () => ({ ...mockConfig, communicationServices: '' })
      });
    });

    it('deployTrigger should not make HTTP call', async () => {
      await service.deployTrigger(tenantId);
      httpMock.expectNone(() => true);
    });

    it('executePipeline should return null', async () => {
      const result = await service.executePipeline(tenantId, 'pipeline-123');
      expect(result).toBeNull();
      httpMock.expectNone(() => true);
    });

    it('getPipelineExecutions should return empty array', async () => {
      const result = await service.getPipelineExecutions(tenantId, 'p1', 'type', 0, 10);
      expect(result).toEqual([]);
      httpMock.expectNone(() => true);
    });

    it('deployNotificationSubscription should not make HTTP call', async () => {
      await service.deployNotificationSubscription(tenantId, 'sub-1');
      httpMock.expectNone(() => true);
    });

    it('undeployNotificationSubscription should not make HTTP call', async () => {
      await service.undeployNotificationSubscription(tenantId, 'sub-1');
      httpMock.expectNone(() => true);
    });

    it('syncNotificationSchedule should not make HTTP call', async () => {
      await service.syncNotificationSchedule(tenantId);
      httpMock.expectNone(() => true);
    });
  });

  describe('movePipelinesToAdapter', () => {
    it('should PATCH the move endpoint with the request body and return the response', async () => {
      const promise = service.movePipelinesToAdapter(tenantId, {
        pipelineRtIds: ['p1', 'p2'],
        targetAdapterRtId: 'adapter-new',
        redeploy: true
      });

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/pipeline/move-to-adapter`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        pipelineRtIds: ['p1', 'p2'],
        targetAdapterRtId: 'adapter-new',
        redeploy: true
      });

      req.flush({
        results: [
          {
            pipelineRtId: 'p1',
            success: true,
            oldAdapterRtId: 'adapter-old',
            newAdapterRtId: 'adapter-new',
            errorMessage: null
          },
          {
            pipelineRtId: 'p2',
            success: false,
            oldAdapterRtId: null,
            newAdapterRtId: null,
            errorMessage: 'pipeline not found'
          }
        ]
      });

      const result = await promise;
      expect(result.results.length).toBe(2);
      expect(result.results[0].success).toBe(true);
      expect(result.results[0].newAdapterRtId).toBe('adapter-new');
      expect(result.results[1].success).toBe(false);
      expect(result.results[1].errorMessage).toBe('pipeline not found');
    });
  });

  describe('getWorkloadVariables', () => {
    it('should call the correct endpoint and return the response', async () => {
      const promise = service.getWorkloadVariables(tenantId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/communication/workload-variables`);
      expect(req.request.method).toBe('GET');
      req.flush([
        { placeholder: '{{context.tenantId}}', description: 'tenant id', sampleValue: null },
        { placeholder: '{{domain.default}}', description: 'default domain', sampleValue: 'staging.octo-mesh.com' },
        { placeholder: '{{service.authority}}', description: 'identity authority', sampleValue: 'https://identity.staging.octo-mesh.com' }
      ]);

      const result = await promise;
      expect(result.length).toBe(3);
      expect(result[0].placeholder).toBe('{{context.tenantId}}');
      expect(result[0].sampleValue).toBeNull();
      expect(result[2].placeholder).toBe('{{service.authority}}');
      expect(result[2].sampleValue).toBe('https://identity.staging.octo-mesh.com');
    });

    it('should return empty array when communication services URL is not configured', async () => {
      // Re-create service against a config without communicationServices to
      // exercise the early-return branch — same pattern as getDomains and
      // the deploy* methods.
      const emptyConfigService = {
        config: { ...mockConfig, communicationServices: '' }
      };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          CommunicationService,
          provideHttpClient(withXhr()),
          provideHttpClientTesting(),
          { provide: CONFIGURATION_SERVICE, useValue: emptyConfigService }
        ]
      });
      const localService = TestBed.inject(CommunicationService);
      const localHttp = TestBed.inject(HttpTestingController);

      const result = await localService.getWorkloadVariables(tenantId);

      expect(result).toEqual([]);
      localHttp.verify();
    });
  });

  describe('getAdapterMetrics', () => {
    const adapterRtId = 'adapter-123';
    const adapterCkTypeId = 'System.Communication/Adapter';
    const expectedRtEntityId = encodeURIComponent(`${adapterCkTypeId}@${adapterRtId}`);

    it('GETs the controller endpoint and returns parsed samples', async () => {
      const promise = service.getAdapterMetrics(tenantId, adapterRtId, adapterCkTypeId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics`);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.has('since')).toBe(false);
      req.flush([
        { adapterRtEntityId: `${adapterCkTypeId}@${adapterRtId}`, timestamp: '2026-06-05T17:00:00Z',
          cpuPercent: 12.5, workingSetBytes: 100, gcHeapBytes: 50, threadCount: 4 }
      ]);

      const result = await promise;
      expect(result.length).toBe(1);
      expect(result[0].cpuPercent).toBe(12.5);
    });

    it('appends the since query parameter for incremental polling', async () => {
      const since = new Date('2026-06-05T17:00:00Z');
      const promise = service.getAdapterMetrics(tenantId, adapterRtId, adapterCkTypeId, since);

      const req = httpMock.expectOne(request => request.url === `${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics` &&
                request.params.get('since') === since.toISOString());
      req.flush([]);
      await promise;
    });

    it('returns an empty array on 404 (adapter not connected) instead of throwing', async () => {
      // The controller surfaces "tenant not enabled" / "adapter not loaded" as 404.
      // The UI must render an empty sparkline, not an error toast.
      const promise = service.getAdapterMetrics(tenantId, adapterRtId, adapterCkTypeId);

      const req = httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics`);
      req.flush({ errorMessage: 'Adapter not loaded' }, { status: 404, statusText: 'Not Found' });

      const result = await promise;
      expect(result).toEqual([]);
    });

    it('getAdapterMetricsResult reports a 404 as notFound so pollers can back off (AB#5546)', async () => {
      const promise = service.getAdapterMetricsResult(tenantId, adapterRtId, adapterCkTypeId);
      httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics`)
        .flush({ errorMessage: 'Adapter not loaded' }, { status: 404, statusText: 'Not Found' });
      expect(await promise).toEqual({ samples: [], notFound: true });

      const ok = service.getAdapterMetricsResult(tenantId, adapterRtId, adapterCkTypeId);
      httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics`).flush([]);
      expect(await ok).toEqual({ samples: [], notFound: false });
    });

    it('getAdapterMetricsResult rethrows other errors', async () => {
      const promise = service.getAdapterMetricsResult(tenantId, adapterRtId, adapterCkTypeId);
      httpMock.expectOne(`${mockConfig.communicationServices}${tenantId}/v1/adapter/${expectedRtEntityId}/metrics`)
        .flush('boom', { status: 500, statusText: 'Server Error' });
      await expect(promise).rejects.toBeTruthy();
    });

    it('returns empty array when the communication services URL is not configured', async () => {
      const emptyConfig = { ...mockConfig, communicationServices: '' };
      const emptyConfigService = {
        config: emptyConfig
      };

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          CommunicationService,
          provideHttpClient(withXhr()),
          provideHttpClientTesting(),
          { provide: CONFIGURATION_SERVICE, useValue: emptyConfigService }
        ]
      });
      const localService = TestBed.inject(CommunicationService);
      const localHttp = TestBed.inject(HttpTestingController);

      const result = await localService.getAdapterMetrics(tenantId, adapterRtId, adapterCkTypeId);

      expect(result).toEqual([]);
      localHttp.verify();
    });
  });
});
