import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApollo } from 'apollo-angular';
import { ApolloLink, InMemoryCache } from '@apollo/client/core';
import { ServerError } from '@apollo/client/errors';
import { Observable, of, throwError } from 'rxjs';
import { CommunicationService, workloadKindOf } from './communication.service';
import { CONFIGURATION_SERVICE } from './configuration.service';
import { TENANT_ID_PROVIDER } from './tenant-provider';
import { AddInConfiguration } from '../shared/addInConfiguration';
import { OCTO_SILENT_ERRORS } from '../shared/octo-error-link';
import { ckMethodOrRestErrorMessageOf, ckMethodOrRestStatusOf } from '../shared/ck-method-fallback';
import { CkMethodError } from '../shared/ck-method-error';
import { METHOD_HANDLER_NOT_AVAILABLE_CODE } from '../shared/identity-method-error';

/**
 * AB#10949: the communication writes run their CK methods through GraphQL and fall back to REST on a schema without the
 * method and on METHOD_HANDLER_NOT_AVAILABLE; every other method error reaches the caller and is never retried through
 * REST. A real Apollo client runs against a scripted link, so the spec sees what goes over the wire.
 */
describe('CommunicationService CK methods (AB#10949)', () => {
  const base = 'https://comm.example.com/';
  const tenant = 'tenant-a';
  const api = `${base}${tenant}/v1/`;
  const rtId = '65f0c0ffee65f0c0ffee65f0';

  interface Call { operationName: string; variables: Record<string, unknown>; context: Record<string, unknown> }
  let calls: Call[];
  let respond: (call: Call) => Observable<ApolloLink.Result>;
  let httpMock: HttpTestingController;
  let service: CommunicationService;
  let currentTenant: string;
  let info: ReturnType<typeof vi.spyOn>;

  const ok = (data: Record<string, unknown>) => of({ data: { runtime: data } } as unknown as ApolloLink.Result);
  const methodError = (code: string, parameters: Record<string, unknown> = {}) => of({
    data: null,
    errors: [{ message: `The CK method call failed: ${code}`, extensions: { code, codes: [code], parameters } }]
  } as unknown as ApolloLink.Result);
  /** What GraphQL.NET sends for a schema mismatch: HTTP 400 application/json, which Apollo 4 turns into a ServerError. */
  const schemaMismatch = (): Observable<ApolloLink.Result> => throwError(() => new ServerError('Response not successful', {
    response: new Response(null, { status: 400 }),
    bodyText: JSON.stringify({
      errors: [{
        message: 'Cannot query field \'deploy\' on type \'SystemCommunicationDataFlowMutations\'.',
        extensions: { code: 'FIELDS_ON_CORRECT_TYPE', codes: ['FIELDS_ON_CORRECT_TYPE'] }
      }]
    })
  }));
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  /** Waits until the service sent its next HTTP request (the method path awaits the tenant provider and the link). */
  async function expectPost(url: string) {
    for (let i = 0; i < 20; i++) {
      const pending = httpMock.match(r => r.urlWithParams.startsWith(url));
      if (pending.length) {
        expect(pending.length).toBe(1);
        expect(pending[0].request.method).toBe('POST');
        return pending[0];
      }
      await tick();
    }
    throw new Error(`no request to ${url}`);
  }

  beforeEach(() => {
    calls = [];
    currentTenant = tenant;
    respond = () => ok({});
    const link = new ApolloLink(operation => {
      const call: Call = {
        operationName: operation.operationName ?? '',
        variables: operation.variables as Record<string, unknown>,
        context: operation.getContext() as Record<string, unknown>
      };
      calls.push(call);
      return respond(call);
    });
    info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideApollo(() => ({ link, cache: new InMemoryCache() })),
        {
          provide: CONFIGURATION_SERVICE,
          useValue: { config: { communicationServices: base } as AddInConfiguration, loadConfigAsync: vi.fn() }
        },
        { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve(currentTenant) }
      ]
    });
    service = TestBed.inject(CommunicationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  describe('method path: the named method runs, no request reaches the deprecated REST endpoint', () => {
    const cases: {
      name: string;
      run: (s: CommunicationService) => Promise<unknown>;
      operation: string;
      variables: Record<string, unknown>;
      rest: string;
    }[] = [
      { name: 'deployPool', run: s => s.deployPool(tenant, rtId), operation: 'communicationDeploymentSiteDeploy',
        variables: { rtId }, rest: `${api}deploymentsite/deploy` },
      { name: 'undeployPool', run: s => s.undeployPool(tenant, rtId), operation: 'communicationDeploymentSiteUndeploy',
        variables: { rtId }, rest: `${api}deploymentsite/undeploy` },
      { name: 'deployDataFlow', run: s => s.deployDataFlow(tenant, rtId), operation: 'communicationDataFlowDeploy',
        variables: { rtId }, rest: `${api}dataFlow/deploy` },
      { name: 'undeployDataFlow', run: s => s.undeployDataFlow(tenant, rtId), operation: 'communicationDataFlowUndeploy',
        variables: { rtId }, rest: `${api}dataFlow/undeploy` },
      { name: 'deployTrigger', run: s => s.deployTrigger(tenant), operation: 'communicationPipelineTriggerDeployAll',
        variables: {}, rest: `${api}pipelineTrigger/deploy` },
      { name: 'deployAdapterConfigurationUpdate',
        run: s => s.deployAdapterConfigurationUpdate(tenant, rtId, 'System.Communication/Adapter'),
        operation: 'communicationAdapterDeployUpdate', variables: { rtId }, rest: `${api}adapter/deployUpdate` },
      { name: 'deployWorkload (adapter)', run: s => s.deployWorkload(tenant, rtId, 'System.Communication/Adapter'),
        operation: 'communicationAdapterDeploy', variables: { rtId }, rest: `${api}deploymentsite/workloads/deploy` },
      { name: 'deployWorkload (application)', run: s => s.deployWorkload(tenant, rtId, 'System.Communication/Application'),
        operation: 'communicationApplicationDeploy', variables: { rtId }, rest: `${api}deploymentsite/workloads/deploy` },
      { name: 'undeployWorkload (adapter pool)',
        run: s => s.undeployWorkload(tenant, rtId, 'System.Communication-4.19.0/AdapterPool-1'),
        operation: 'communicationAdapterPoolUndeploy', variables: { rtId }, rest: `${api}deploymentsite/workloads/undeploy` },
      { name: 'wakeWorkload (application)', run: s => s.wakeWorkload(tenant, rtId, 'System.Communication/Application'),
        operation: 'communicationApplicationWake', variables: { rtId }, rest: `${api}adapter/${rtId}/wake` },
      { name: 'deployPipelineDefinition',
        run: s => s.deployPipelineDefinition(tenant, 'a1', 'System.Communication/Adapter', rtId,
          'System.Communication/Pipeline', 'definition: yaml'),
        operation: 'communicationPipelineDeploy',
        variables: { rtId, input: { adapterRtId: 'a1', pipelineDefinition: 'definition: yaml' } },
        rest: `${api}pipeline/deploy` }
    ];

    for (const c of cases) {
      it(c.name, async () => {
        await c.run(service);

        expect(calls.map(call => call.operationName)).toEqual([c.operation]);
        expect(calls[0].variables).toEqual(c.variables);
        expect(calls[0].context[OCTO_SILENT_ERRORS]).toBe(true);
        httpMock.expectNone(r => r.url.startsWith(c.rest));
      });
    }
  });

  describe('deployWorkload', () => {
    it('reads the workload type once when the caller does not name it and calls Deploy on that type', async () => {
      respond = call => call.operationName === 'communicationWorkloadType'
        ? ok({ systemCommunicationDeployableWorkload: { items: [{ rtId, ckTypeId: 'System.Communication/AdapterPool' }] } })
        : ok({ systemCommunicationAdapterPools: { deploy: { invocationId: 'i', result: null } } });

      const outcome = await service.deployWorkload(tenant, rtId);

      expect(calls.map(c => c.operationName)).toEqual(['communicationWorkloadType', 'communicationAdapterPoolDeploy']);
      expect(outcome).toEqual({ warning: null });
    });

    it('returns the warning of the method result', async () => {
      respond = () => ok({ systemCommunicationAdapters: { deploy: { invocationId: 'i', result: { warning: 'CPU overridden' } } } });

      expect(await service.deployWorkload(tenant, rtId, 'System.Communication/Adapter')).toEqual({ warning: 'CPU overridden' });
    });

    it('returns the warning of a REST 200 answer, and none for 204', async () => {
      respond = () => schemaMismatch();

      const first = service.deployWorkload(tenant, rtId, 'System.Communication/Adapter');
      (await expectPost(`${api}deploymentsite/workloads/deploy`)).flush({ warning: 'Memory overridden' });
      expect(await first).toEqual({ warning: 'Memory overridden' });

      const second = service.deployWorkload(tenant, rtId, 'System.Communication/Adapter');
      (await expectPost(`${api}deploymentsite/workloads/deploy`)).flush(null, { status: 204, statusText: 'No Content' });
      expect(await second).toEqual({ warning: null });
    });

    it('passes a workload whose type cannot be read to REST for this call only', async () => {
      respond = () => ok({ systemCommunicationDeployableWorkload: { items: [] } });

      const call = service.deployWorkload(tenant, rtId);
      (await expectPost(`${api}deploymentsite/workloads/deploy`)).flush(null, { status: 204, statusText: 'No Content' });
      await call;

      expect(info).not.toHaveBeenCalled();
      respond = call2 => call2.operationName === 'communicationWorkloadType'
        ? ok({ systemCommunicationDeployableWorkload: { items: [{ rtId, ckTypeId: 'System.Communication/Adapter' }] } })
        : ok({ systemCommunicationAdapters: { deploy: { invocationId: 'i', result: null } } });
      await service.deployWorkload(tenant, rtId);
      expect(calls.at(-1)?.operationName).toBe('communicationAdapterDeploy');
    });
  });

  describe('fallback', () => {
    it('completes the request through REST on a schema without the method, then uses REST for the tenant, logged once', async () => {
      respond = () => schemaMismatch();

      const first = service.deployDataFlow(tenant, rtId);
      (await expectPost(`${api}dataFlow/deploy`)).flush(null);
      await first;

      const second = service.deployDataFlow(tenant, rtId);
      (await expectPost(`${api}dataFlow/deploy`)).flush(null);
      await second;

      expect(calls.length).toBe(1);
      expect(info).toHaveBeenCalledTimes(1);
      const logged = String(info.mock.calls[0][0]);
      expect(logged).toContain('deployDataFlow');
      expect(logged).toContain(tenant);
      expect(logged).not.toContain(rtId);
    });

    it('falls back on METHOD_HANDLER_NOT_AVAILABLE', async () => {
      respond = () => methodError(METHOD_HANDLER_NOT_AVAILABLE_CODE);

      const call = service.deployPool(tenant, rtId);
      (await expectPost(`${api}deploymentsite/deploy`)).flush(null);
      await call;

      expect(info).toHaveBeenCalledTimes(1);
    });

    it('keeps the fallback per operation: another operation still runs its method', async () => {
      respond = () => schemaMismatch();
      const first = service.deployDataFlow(tenant, rtId);
      (await expectPost(`${api}dataFlow/deploy`)).flush(null);
      await first;

      respond = () => ok({ systemCommunicationDataFlows: { undeploy: { invocationId: 'i' } } });
      await service.undeployDataFlow(tenant, rtId);

      expect(calls.map(c => c.operationName)).toEqual(['communicationDataFlowDeploy', 'communicationDataFlowUndeploy']);
    });

    it('raises every other method error as CkMethodError with the controller text and never calls REST', async () => {
      respond = () => methodError('DATA_FLOW_DEPLOY_FAILED', { message: 'Adapter rejected the pipeline: node X', reason: 'adapter-rejected' });

      const error = await service.deployDataFlow(tenant, rtId).catch(e => e);

      expect(error).toBeInstanceOf(CkMethodError);
      expect(error.code).toBe('DATA_FLOW_DEPLOY_FAILED');
      expect(error.message).toBe('Adapter rejected the pipeline: node X');
      expect(error.parameters).toEqual({ message: 'Adapter rejected the pipeline: node X', reason: 'adapter-rejected' });
      expect(ckMethodOrRestErrorMessageOf(error)).toBe('Adapter rejected the pipeline: node X');
      httpMock.expectNone(`${api}dataFlow/deploy?dataFlowRtId=${rtId}`);
      expect(info).not.toHaveBeenCalled();

      // Not remembered as a fallback either: the next call runs the method again.
      respond = () => ok({ systemCommunicationDataFlows: { deploy: { invocationId: 'i' } } });
      await service.deployDataFlow(tenant, rtId);
      expect(calls.length).toBe(2);
    });

    it('keeps the gateway message for an error without a message parameter (COMMUNICATION_DISABLED)', async () => {
      respond = () => methodError('COMMUNICATION_DISABLED');

      const error = await service.deployPool(tenant, rtId).catch(e => e);

      expect(error).toBeInstanceOf(CkMethodError);
      expect(error.message).toBe('The CK method call failed: COMMUNICATION_DISABLED');
    });

    it('uses REST for a tenant other than the current one, so the method never lands in the wrong tenant', async () => {
      currentTenant = 'tenant-b';

      const call = service.deployPool(tenant, rtId);
      (await expectPost(`${api}deploymentsite/deploy`)).flush(null);
      await call;

      expect(calls.length).toBe(0);
    });
  });

  describe('results', () => {
    it('executePipeline sends the input as the serialized REST body and maps the started execution', async () => {
      respond = () => ok({ systemCommunicationPipelines: { execute: { invocationId: 'i', result: {
        executionId: 'exec-1', startedAt: '2026-12-13T10:00:00Z'
      } } } });

      const result = await service.executePipeline(tenant, rtId, { body: { a: 1 } });

      expect(calls[0].operationName).toBe('communicationPipelineExecute');
      expect(calls[0].variables).toEqual({ rtId, input: { input: '{"body":{"a":1}}' } });
      expect(result?.id).toBe('exec-1');
      expect(result?.dateTime).toEqual(new Date('2026-12-13T10:00:00Z'));
      httpMock.expectNone(r => r.url.startsWith(`${api}pipeline/execute`));
    });

    it('executePipeline without input sends no input', async () => {
      respond = () => ok({ systemCommunicationPipelines: { execute: { invocationId: 'i', result: {
        executionId: 'exec-2', startedAt: '2026-12-13T10:00:00Z'
      } } } });

      await service.executePipeline(tenant, rtId);

      expect(calls[0].variables).toEqual({ rtId, input: null });
    });

    it('rotateAdapterServiceAccountSecret maps the method result (no secret in it)', async () => {
      respond = () => ok({ systemCommunicationAdapters: { rotateServiceAccountSecret: { invocationId: 'i', result: {
        clientId: 'adapter-client', configurationWellKnownName: 'sa-1', wasCreated: false,
        requiresPipelineRedeploy: true, message: 'Redeploy the pipelines.'
      } } } });

      const result = await service.rotateAdapterServiceAccountSecret(tenant, rtId);

      expect(calls[0].operationName).toBe('communicationAdapterRotateServiceAccountSecret');
      expect(result).toEqual({
        clientId: 'adapter-client', configurationWellKnownName: 'sa-1', wasCreated: false,
        requiresPipelineRedeploy: true, message: 'Redeploy the pipelines.'
      });
      httpMock.expectNone(r => r.url.includes('serviceAccount/rotateSecret'));
    });

    it('rotateAdapterServiceAccountSecret never substitutes a default result', async () => {
      respond = () => ok({ systemCommunicationAdapters: { rotateServiceAccountSecret: { invocationId: 'i', result: null } } });

      await expect(service.rotateAdapterServiceAccountSecret(tenant, rtId)).rejects.toThrow(/without a result/);
    });
  });

  describe('helpers', () => {
    it('workloadKindOf reads versioned and version-less type ids', () => {
      expect(workloadKindOf('System.Communication/Adapter')).toBe('Adapter');
      expect(workloadKindOf('System.Communication-4.19.0/AdapterPool-1')).toBe('AdapterPool');
      expect(workloadKindOf('System.Communication/Application')).toBe('Application');
      expect(workloadKindOf('System.Communication/DataFlow')).toBeNull();
      expect(workloadKindOf(undefined)).toBeNull();
    });

    it('ckMethodOrRestErrorMessageOf reads the REST answers as before', () => {
      expect(ckMethodOrRestErrorMessageOf(new HttpErrorResponse({ status: 400, error: { errorMessage: 'bad adapter' } })))
        .toBe('bad adapter');
      expect(ckMethodOrRestErrorMessageOf(new HttpErrorResponse({ status: 409, error: 'plain text' }))).toBe('plain text');
      expect(ckMethodOrRestErrorMessageOf(new HttpErrorResponse({ status: 404, error: { title: 'Not found' } })))
        .toBe('Not found');
      expect(ckMethodOrRestErrorMessageOf(new HttpErrorResponse({ status: 500, statusText: 'Server Error' })))
        .toBe('500: Server Error');
      expect(ckMethodOrRestErrorMessageOf(new Error('other'))).toBeNull();
    });

    it('ckMethodOrRestStatusOf maps the method reason to the REST status', () => {
      expect(ckMethodOrRestStatusOf(new CkMethodError('DATA_FLOW_DEPLOY_FAILED', 'm', { reason: 'adapter-service' }))).toBe(404);
      expect(ckMethodOrRestStatusOf(new CkMethodError('DATA_FLOW_DEPLOY_FAILED', 'm', { reason: 'adapter-rejected' }))).toBe(422);
      expect(ckMethodOrRestStatusOf(new CkMethodError('DATA_FLOW_DEPLOY_FAILED', 'm', { reason: 'unexpected' }))).toBe(400);
      expect(ckMethodOrRestStatusOf(new CkMethodError('COMMUNICATION_DISABLED', 'm'))).toBeNull();
      expect(ckMethodOrRestStatusOf(new HttpErrorResponse({ status: 404 }))).toBe(404);
      expect(ckMethodOrRestStatusOf(new Error('x'))).toBeNull();
    });
  });
});
