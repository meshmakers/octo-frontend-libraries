import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HTTP_INTERCEPTORS, HttpContext, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { MessageService, MM_CALLER_HANDLED_STATUSES, MmHttpErrorInterceptor } from '@meshmakers/shared-services';
import { IdentityService } from './identity-service';
import { CONFIGURATION_SERVICE } from './configuration.service';
import { TENANT_ID_PROVIDER } from './tenant-provider';
import { AddInConfiguration } from '../shared/addInConfiguration';

describe('IdentityService group calls take an HttpContext', () => {
  let service: IdentityService;
  let httpMock: HttpTestingController;
  let showError: ReturnType<typeof vi.fn>;

  const groupsUrl = 'https://identity.example.com/customer-a/v1/groups';
  const callerHandlesForbidden = (): HttpContext => new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [403]);
  const selfGrantProblem = { status: 403, title: 'You cannot grant additional roles to yourself.', code: 'self-grant', detail: 'platform-role' };

  interface GroupCall {
    name: string;
    method: string;
    url: string;
    run: (context?: HttpContext) => Promise<unknown>;
  }

  const groupCalls = (): GroupCall[] => [
    { name: 'createGroup', method: 'POST', url: groupsUrl, run: context => service.createGroup({ groupName: 'Accounting' }, context) },
    { name: 'updateGroup', method: 'PUT', url: `${groupsUrl}/g1`, run: context => service.updateGroup('g1', { groupName: 'Accounting' }, context) },
    { name: 'updateGroupRoles', method: 'PUT', url: `${groupsUrl}/g1/roles`, run: context => service.updateGroupRoles('g1', ['r1'], context) },
    { name: 'addUserToGroup', method: 'PUT', url: `${groupsUrl}/g1/members/users/u1`, run: context => service.addUserToGroup('g1', 'u1', context) },
    { name: 'removeUserFromGroup', method: 'DELETE', url: `${groupsUrl}/g1/members/users/u1`, run: context => service.removeUserFromGroup('g1', 'u1', context) },
    { name: 'addGroupToGroup', method: 'PUT', url: `${groupsUrl}/g1/members/groups/g2`, run: context => service.addGroupToGroup('g1', 'g2', context) },
    { name: 'removeGroupFromGroup', method: 'DELETE', url: `${groupsUrl}/g1/members/groups/g2`, run: context => service.removeGroupFromGroup('g1', 'g2', context) }
  ];

  const tick = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    showError = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: MmHttpErrorInterceptor, multi: true },
        { provide: MessageService, useValue: { showError } },
        IdentityService,
        { provide: CONFIGURATION_SERVICE, useValue: { config: { issuer: 'https://identity.example.com/' } as AddInConfiguration, loadConfigAsync: vi.fn() } },
        { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve('customer-a') }
      ]
    });
    service = TestBed.inject(IdentityService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it.each(groupCalls().map(call => [call.name]))('%s sends the given context with the request', async (name) => {
    const call = groupCalls().find(candidate => candidate.name === name)!;
    const context = callerHandlesForbidden();
    const pending = call.run(context);
    await tick();

    const request = httpMock.expectOne(testRequest => testRequest.method === call.method && testRequest.url === call.url);
    expect(request.request.context.get(MM_CALLER_HANDLED_STATUSES)).toEqual([403]);
    request.flush(call.method === 'POST' || call.name === 'updateGroup' ? { id: 'g1' } : null);
    await pending;
  });

  it.each(groupCalls().map(call => [call.name]))('%s without a context keeps the default reporting', async (name) => {
    const call = groupCalls().find(candidate => candidate.name === name)!;
    const pending = call.run();
    await tick();

    const request = httpMock.expectOne(testRequest => testRequest.method === call.method && testRequest.url === call.url);
    expect(request.request.context.get(MM_CALLER_HANDLED_STATUSES)).toEqual([]);
    request.flush(null);
    await pending;
  });

  it('with MM_CALLER_HANDLED_STATUSES [403] the interceptor stays silent for a self-grant refusal', async () => {
    const settled = service.addUserToGroup('g1', 'u1', callerHandlesForbidden()).then(() => null, (error: unknown) => error);
    await tick();
    httpMock.expectOne(`${groupsUrl}/g1/members/users/u1`).flush(selfGrantProblem, { status: 403, statusText: 'Forbidden' });

    const error = await settled;

    expect(showError).not.toHaveBeenCalled();
    expect(MmHttpErrorInterceptor.reportsToUser(error)).toBe(false);
    expect((error as { error?: { detail?: string } }).error?.detail).toBe('platform-role');
  });

  it('without a context the interceptor still reports the self-grant refusal', async () => {
    const settled = service.addUserToGroup('g1', 'u1').then(() => null, (error: unknown) => error);
    await tick();
    httpMock.expectOne(`${groupsUrl}/g1/members/users/u1`).flush(selfGrantProblem, { status: 403, statusText: 'Forbidden' });

    const error = await settled;

    expect(showError).toHaveBeenCalledWith('You cannot grant additional roles to yourself.');
    expect(MmHttpErrorInterceptor.reportsToUser(error)).toBe(true);
  });
});
