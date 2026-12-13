import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideApollo } from 'apollo-angular';
import { ApolloLink, InMemoryCache } from '@apollo/client/core';
import { ServerError } from '@apollo/client/errors';
import { Observable, of, throwError } from 'rxjs';
import { IdentityService } from './identity-service';
import { CONFIGURATION_SERVICE } from './configuration.service';
import { TENANT_ID_PROVIDER } from './tenant-provider';
import { AddInConfiguration } from '../shared/addInConfiguration';
import { OCTO_SILENT_ERRORS } from '../shared/octo-error-link';
import { IdentityMethodError, METHOD_HANDLER_NOT_AVAILABLE_CODE } from '../shared/identity-method-error';
import { CkMethodError } from '../shared/ck-method-error';
import { ckMethodOrRestErrorMessageOf } from '../shared/ck-method-fallback';
import { CrossTenantGrantError } from '../shared/crossTenantGrantError';

/**
 * AB#10949: the identity admin writes run their CK methods through GraphQL and fall back to REST on a schema without the
 * method and on METHOD_HANDLER_NOT_AVAILABLE; every other method error reaches the caller as IdentityMethodError (with
 * the text of the replaced REST endpoint) and is never retried through REST. A real Apollo client runs against a
 * scripted link, so the spec sees what goes over the wire.
 */
describe('IdentityService admin CK methods (AB#10949)', () => {
  const issuer = 'https://identity.example.com/';
  const tenant = 'tenant-a';
  const api = `${issuer}${tenant}/v1/`;
  const groupId = '65f0c0ffee65f0c0ffee65f0';
  const roleA = '65f0c0ffee65f0c0ffee65a1';
  const roleB = '65f0c0ffee65f0c0ffee65b2';
  const userId = '65f0c0ffee65f0c0ffee65c3';
  const childId = '65f0c0ffee65f0c0ffee65d4';

  interface Call { operationName: string; variables: Record<string, unknown>; context: Record<string, unknown> }
  let calls: Call[];
  let respond: (call: Call) => Observable<ApolloLink.Result>;
  let httpMock: HttpTestingController;
  let service: IdentityService;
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
        message: 'Cannot query field \'createGroup\' on type \'SystemIdentityGroupMutations\'.',
        extensions: { code: 'FIELDS_ON_CORRECT_TYPE', codes: ['FIELDS_ON_CORRECT_TYPE'] }
      }]
    })
  }));
  const roles = (items: { rtId: string; name: string }[]) => ok({ systemIdentityRole: { items } });
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  /** Waits until the service sent its next HTTP request matching `predicate` (the method path awaits the link). */
  async function expectRequest(method: string, url: string): Promise<TestRequest> {
    for (let i = 0; i < 30; i++) {
      const pending = httpMock.match((r: HttpRequest<unknown>) => r.method === method && r.urlWithParams === url);
      if (pending.length) {
        expect(pending.length).toBe(1);
        return pending[0];
      }
      await tick();
    }
    throw new Error(`no ${method} ${url}`);
  }

  beforeEach(() => {
    calls = [];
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
          useValue: { config: { issuer } as AddInConfiguration, loadConfigAsync: vi.fn() }
        },
        { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve(tenant) }
      ]
    });
    service = TestBed.inject(IdentityService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  describe('groups', () => {
    describe('method path: the named method runs, no request reaches the deprecated REST endpoint', () => {
      const cases: {
        name: string;
        run: (s: IdentityService) => Promise<unknown>;
        operation: string;
        variables: Record<string, unknown>;
      }[] = [
        { name: 'deleteGroup', run: s => s.deleteGroup(groupId), operation: 'identityGroupDeleteGroup',
          variables: { rtId: groupId } },
        { name: 'addUserToGroup', run: s => s.addUserToGroup(groupId, userId), operation: 'identityGroupAddMember',
          variables: { rtId: groupId, input: { memberKind: 'USER', memberId: userId } } },
        { name: 'removeUserFromGroup', run: s => s.removeUserFromGroup(groupId, userId),
          operation: 'identityGroupRemoveMember', variables: { rtId: groupId, input: { memberKind: 'USER', memberId: userId } } },
        { name: 'addClientToGroup', run: s => s.addClientToGroup(groupId, 'svc-client'), operation: 'identityGroupAddMember',
          variables: { rtId: groupId, input: { memberKind: 'CLIENT', memberId: 'svc-client' } } },
        { name: 'removeClientFromGroup', run: s => s.removeClientFromGroup(groupId, 'svc-client'),
          operation: 'identityGroupRemoveMember',
          variables: { rtId: groupId, input: { memberKind: 'CLIENT', memberId: 'svc-client' } } },
        { name: 'addGroupToGroup', run: s => s.addGroupToGroup(groupId, childId), operation: 'identityGroupAddChildGroup',
          variables: { rtId: groupId, input: { childGroupId: childId } } },
        { name: 'removeGroupFromGroup', run: s => s.removeGroupFromGroup(groupId, childId),
          operation: 'identityGroupRemoveChildGroup', variables: { rtId: groupId, input: { childGroupId: childId } } }
      ];

      for (const c of cases) {
        it(c.name, async () => {
          await c.run(service);

          expect(calls.map(call => call.operationName)).toEqual([c.operation]);
          expect(calls[0].variables).toEqual(c.variables);
          expect(calls[0].context[OCTO_SILENT_ERRORS]).toBe(true);
          httpMock.expectNone(() => true);
        });
      }

      it('createGroup resolves the role ids to names, runs CreateGroup and reads the new group', async () => {
        respond = call => call.operationName === 'identityRoleNamesByIds'
          ? roles([{ rtId: roleB, name: 'Readers' }, { rtId: roleA, name: 'Writers' }])
          : ok({ systemIdentityGroups: { createGroup: { invocationId: 'i', result: groupId } } });

        const created = service.createGroup({ groupName: 'Ops', groupDescription: 'Team', roleIds: [roleA, roleB] });
        (await expectRequest('GET', `${api}groups/${groupId}`)).flush({ id: groupId, groupName: 'Ops' });

        expect(await created).toEqual({ id: groupId, groupName: 'Ops' });
        expect(calls.map(c => c.operationName)).toEqual(['identityRoleNamesByIds', 'identityGroupCreateGroup']);
        expect(calls[0].variables).toEqual({ rtIds: [roleA, roleB], first: 2 });
        expect(calls[1].variables).toEqual({
          input: { groupName: 'Ops', groupDescription: 'Team', roleNames: ['Writers', 'Readers'] }
        });
        httpMock.expectNone(r => r.method !== 'GET');
      });

      it('createGroup without roles reads no role and sends no role names', async () => {
        respond = () => ok({ systemIdentityGroups: { createGroup: { invocationId: 'i', result: groupId } } });

        const created = service.createGroup({ groupName: 'Ops' });
        (await expectRequest('GET', `${api}groups/${groupId}`)).flush({ id: groupId, groupName: 'Ops' });
        await created;

        expect(calls.map(c => c.operationName)).toEqual(['identityGroupCreateGroup']);
        expect(calls[0].variables).toEqual({ input: { groupName: 'Ops', groupDescription: null, roleNames: null } });
      });

      it('updateGroup runs UpdateGroup and reads the group', async () => {
        const updated = service.updateGroup(groupId, { groupName: 'Ops2' });
        (await expectRequest('GET', `${api}groups/${groupId}`)).flush({ id: groupId, groupName: 'Ops2' });

        expect(await updated).toEqual({ id: groupId, groupName: 'Ops2' });
        expect(calls.map(c => c.operationName)).toEqual(['identityGroupUpdateGroup']);
        expect(calls[0].variables).toEqual({ rtId: groupId, input: { groupName: 'Ops2', groupDescription: null } });
      });

      it('updateGroupRoles sends the role names, an empty list as empty names', async () => {
        respond = call => call.operationName === 'identityRoleNamesByIds'
          ? roles([{ rtId: roleA, name: 'Writers' }])
          : ok({ systemIdentityGroups: { setRoles: { invocationId: 'i' } } });

        await service.updateGroupRoles(groupId, [roleA]);
        await service.updateGroupRoles(groupId, []);

        expect(calls.map(c => c.operationName)).toEqual(['identityRoleNamesByIds', 'identityGroupSetRoles', 'identityGroupSetRoles']);
        expect(calls[1].variables).toEqual({ rtId: groupId, input: { roleNames: ['Writers'] } });
        expect(calls[2].variables).toEqual({ rtId: groupId, input: { roleNames: [] } });
        httpMock.expectNone(() => true);
      });
    });

    describe('refusals reach the caller with the REST texts and are never retried through REST', () => {
      it('GROUP_ALREADY_EXISTS on create', async () => {
        respond = () => methodError('GROUP_ALREADY_EXISTS');

        const error = await service.createGroup({ groupName: 'Ops' }).catch(e => e);

        expect(error).toBeInstanceOf(IdentityMethodError);
        expect(error).toBeInstanceOf(CkMethodError);
        expect(error.code).toBe('GROUP_ALREADY_EXISTS');
        expect(error.message).toBe('A group with name \'Ops\' already exists.');
        expect(ckMethodOrRestErrorMessageOf(error)).toBe('A group with name \'Ops\' already exists.');
        httpMock.expectNone(() => true);
      });

      it('an unknown role id changes nothing and names the id', async () => {
        respond = () => roles([{ rtId: roleA, name: 'Writers' }]);

        const error = await service.updateGroupRoles(groupId, [roleA, roleB]).catch(e => e);

        expect(error.code).toBe('ROLE_NOT_FOUND');
        expect(error.message).toBe(`Role with id '${roleB}' not found.`);
        expect(calls.map(c => c.operationName)).toEqual(['identityRoleNamesByIds']);
        httpMock.expectNone(() => true);
      });

      it('ROLE_NOT_FOUND of the method names the role id the caller passed', async () => {
        respond = call => call.operationName === 'identityRoleNamesByIds'
          ? roles([{ rtId: roleA, name: 'Writers' }])
          : methodError('ROLE_NOT_FOUND', { roleName: 'writers' });

        const error = await service.createGroup({ groupName: 'Ops', roleIds: [roleA] }).catch(e => e);

        expect(error.message).toBe(`Role with id '${roleA}' not found.`);
      });

      it('METHOD_FORBIDDEN keeps its reason, so a page can show the self-grant text', async () => {
        respond = call => call.operationName === 'identityRoleNamesByIds'
          ? roles([{ rtId: roleA, name: 'Writers' }])
          : methodError('METHOD_FORBIDDEN', { reason: 'self-grant', detail: 'platform-role' });

        const error = await service.updateGroupRoles(groupId, [roleA]).catch(e => e);

        expect(error).toBeInstanceOf(IdentityMethodError);
        expect(error.code).toBe('METHOD_FORBIDDEN');
        expect(error.parameters).toEqual({ reason: 'self-grant', detail: 'platform-role' });
        expect(error.message).toBe('You cannot grant additional roles to yourself. (METHOD_FORBIDDEN: self-grant)');
        httpMock.expectNone(() => true);
      });

      it('a refused member change carries the guard sentence, code and reason instead of the gateway text', async () => {
        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'self-grant', detail: 'platform-role' });
        const selfGrant = await service.addUserToGroup(groupId, 'u1').catch(e => e);
        expect(selfGrant).toBeInstanceOf(IdentityMethodError);
        expect(selfGrant.message).toBe('You cannot grant additional roles to yourself. (METHOD_FORBIDDEN: self-grant)');
        expect(selfGrant.message).not.toContain('The CK method call failed');

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'role-not-held', roleNames: 'TenantManagement,UserManagement' });
        expect((await service.addGroupToGroup(groupId, 'g2').catch(e => e)).message).toBe(
          'You cannot grant built-in roles you do not hold yourself: TenantManagement, UserManagement. (METHOD_FORBIDDEN: role-not-held)');

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'last-administrator' });
        expect((await service.removeUserFromGroup(groupId, 'u1').catch(e => e)).message).toBe(
          'This change would leave the tenant without a user administrator (a user who holds UserManagement).' +
          ' (METHOD_FORBIDDEN: last-administrator)');

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'built-in-role', roleNames: 'UserManagement' });
        expect((await service.deleteGroup(groupId).catch(e => e)).message).toBe(
          'Built-in roles cannot be renamed or deleted: UserManagement. (METHOD_FORBIDDEN: built-in-role)');

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'data-permission' });
        expect((await service.removeUserFromGroup(groupId, 'u1').catch(e => e)).message).toBe(
          'You are not allowed to make this change. (METHOD_FORBIDDEN: data-permission)');

        respond = () => methodError('METHOD_FORBIDDEN');
        expect((await service.removeUserFromGroup(groupId, 'u1').catch(e => e)).message).toBe(
          'You are not allowed to make this change. (METHOD_FORBIDDEN)');
        httpMock.expectNone(() => true);
      });

      it('GROUP_CYCLE with the REST texts', async () => {
        respond = () => methodError('GROUP_CYCLE', { cycle: 'self' });
        expect((await service.addGroupToGroup(groupId, groupId).catch(e => e)).message)
          .toBe('A group cannot be a member of itself.');

        respond = () => methodError('GROUP_CYCLE', { cycle: 'indirect' });
        expect((await service.addGroupToGroup(groupId, childId).catch(e => e)).message)
          .toBe('Adding this group would create a circular reference.');
        httpMock.expectNone(() => true);
      });

      it('an unknown user member', async () => {
        respond = () => methodError('MEMBER_NOT_FOUND');

        const error = await service.addUserToGroup(groupId, userId).catch(e => e);

        expect(error.message).toBe(`User '${userId}' not found.`);
      });
    });

    describe('answers REST gave as 200 without a change stay a success', () => {
      const cases: { name: string; code: string; run: (s: IdentityService) => Promise<unknown> }[] = [
        { name: 'a user added twice', code: 'MEMBER_ALREADY_IN_GROUP', run: s => s.addUserToGroup(groupId, userId) },
        { name: 'a client added twice', code: 'MEMBER_ALREADY_IN_GROUP', run: s => s.addClientToGroup(groupId, 'svc') },
        { name: 'a non-member user removed', code: 'MEMBER_NOT_IN_GROUP', run: s => s.removeUserFromGroup(groupId, userId) },
        { name: 'an unknown user removed', code: 'MEMBER_NOT_FOUND', run: s => s.removeUserFromGroup(groupId, userId) },
        { name: 'a client rtId that names nothing removed', code: 'MEMBER_NOT_FOUND',
          run: s => s.removeClientFromGroup(groupId, childId) },
        { name: 'a child group added twice', code: 'CHILD_GROUP_ALREADY_IN_GROUP', run: s => s.addGroupToGroup(groupId, childId) },
        { name: 'a non-member child removed', code: 'CHILD_GROUP_NOT_IN_GROUP', run: s => s.removeGroupFromGroup(groupId, childId) }
      ];
      for (const c of cases) {
        it(c.name, async () => {
          respond = () => methodError(c.code);
          await expect(c.run(service)).resolves.toBeUndefined();
          httpMock.expectNone(() => true);
        });
      }

      it('an unknown client id removed is refused, as on REST', async () => {
        respond = () => methodError('MEMBER_NOT_FOUND');

        const error = await service.removeClientFromGroup(groupId, 'svc').catch(e => e);

        expect(error.message).toBe('Client \'svc\' not found. Name the client by its client id or by its rtId.');
      });
    });

    describe('fallback', () => {
      it('completes the request through REST on a schema without the method, then uses REST for the tenant, logged once', async () => {
        respond = () => schemaMismatch();

        const first = service.deleteGroup(groupId);
        (await expectRequest('DELETE', `${api}groups/${groupId}`)).flush(null);
        await first;

        const second = service.deleteGroup(groupId);
        (await expectRequest('DELETE', `${api}groups/${groupId}`)).flush(null);
        await second;

        expect(calls.length).toBe(1);
        expect(info).toHaveBeenCalledTimes(1);
        expect(String(info.mock.calls[0][0])).toContain('IdentityService.deleteGroup');
        expect(String(info.mock.calls[0][0])).not.toContain(groupId);
      });

      it('METHOD_HANDLER_NOT_AVAILABLE completes the request through REST with the role ids', async () => {
        respond = call => call.operationName === 'identityRoleNamesByIds'
          ? roles([{ rtId: roleA, name: 'Writers' }])
          : methodError(METHOD_HANDLER_NOT_AVAILABLE_CODE);

        const call = service.updateGroupRoles(groupId, [roleA]);
        const request = await expectRequest('PUT', `${api}groups/${groupId}/roles`);
        expect(request.request.body).toEqual([roleA]);
        request.flush(null);
        await call;
      });

      it('createGroup on REST posts the body as before and returns its answer', async () => {
        respond = () => schemaMismatch();

        const created = service.createGroup({ groupName: 'Ops', roleIds: [roleA] });
        const request = await expectRequest('POST', `${api}groups`);
        expect(request.request.body).toEqual({ groupName: 'Ops', roleIds: [roleA] });
        request.flush({ id: groupId, groupName: 'Ops' });

        expect(await created).toEqual({ id: groupId, groupName: 'Ops' });
      });

      it('the fallback is per operation: another group write still runs its method', async () => {
        respond = call => call.operationName === 'identityGroupDeleteGroup'
          ? schemaMismatch()
          : ok({ systemIdentityGroups: { addMember: { invocationId: 'i' } } });

        const first = service.deleteGroup(groupId);
        (await expectRequest('DELETE', `${api}groups/${groupId}`)).flush(null);
        await first;
        await service.addUserToGroup(groupId, userId);

        expect(calls.map(c => c.operationName)).toEqual(['identityGroupDeleteGroup', 'identityGroupAddMember']);
      });
    });
  });

  describe('admin provisioning and cross-tenant grants', () => {
    const target = 'child-1';
    const mappingId = '65f0c0ffee65f0c0ffee65e5';
    const result = {
      mappingRtId: mappingId, sourceTenantId: tenant, sourceUserId: userId, sourceUserName: 'alice',
      roleIds: [roleA], groupNames: ['Admins'], outcome: 'created'
    };
    const mapping = {
      id: mappingId, sourceTenantId: tenant, sourceUserId: userId, sourceUserName: 'alice', roleIds: [roleA],
      groupNames: ['Admins']
    };
    const source = { sourceTenantId: tenant, sourceUserId: userId, sourceUserName: 'alice' };

    describe('method path: the named method runs, no request reaches the deprecated REST endpoint', () => {
      const cases: {
        name: string;
        run: (s: IdentityService) => Promise<unknown>;
        operation: string;
        field: string;
        variables: Record<string, unknown>;
        returns: unknown;
      }[] = [
        { name: 'provisionCurrentUser', run: s => s.provisionCurrentUser(target), operation: 'identityMappingProvisionCurrentUser',
          field: 'provisionCurrentUser', variables: { input: { targetTenantId: target } }, returns: mapping },
        { name: 'createAdminProvisioning', run: s => s.createAdminProvisioning(target, { ...source, roleIds: [roleA] }),
          operation: 'identityMappingProvisionAdmin', field: 'provisionAdmin',
          variables: { input: { targetTenantId: target, ...source, roleIds: [roleA] } }, returns: mapping },
        { name: 'createAdminProvisioningWithGroups',
          run: s => s.createAdminProvisioningWithGroups(target, { ...source, groupIds: [groupId] }),
          operation: 'identityMappingProvisionAdminWithGroups', field: 'provisionAdminWithGroups',
          variables: { input: { targetTenantId: target, ...source, groupIds: [groupId] } }, returns: mapping },
        { name: 'deleteAdminProvisioning', run: s => s.deleteAdminProvisioning(target, mappingId),
          operation: 'identityMappingRemoveAdminProvisioning', field: 'removeAdminProvisioning',
          variables: { input: { targetTenantId: target, mappingRtId: mappingId } }, returns: undefined },
        { name: 'createExternalTenantUserMapping',
          run: s => s.createExternalTenantUserMapping({ ...source, roleIds: [roleA] }),
          operation: 'identityMappingCreateMapping', field: 'createMapping',
          variables: { input: { ...source, roleIds: [roleA], groupIds: null } }, returns: mapping },
        { name: 'deleteExternalTenantUserMapping', run: s => s.deleteExternalTenantUserMapping(mappingId),
          operation: 'identityMappingDeleteMapping', field: 'deleteMapping', variables: { rtId: mappingId },
          returns: undefined }
      ];

      for (const c of cases) {
        it(c.name, async () => {
          respond = () => ok({ systemIdentityExternalTenantUserMappings: { [c.field]: { invocationId: 'i', result } } });

          expect(await c.run(service)).toEqual(c.returns);

          expect(calls.map(call => call.operationName)).toEqual([c.operation]);
          expect(calls[0].variables).toEqual(c.variables);
          expect(calls[0].context[OCTO_SILENT_ERRORS]).toBe(true);
          httpMock.expectNone(() => true);
        });
      }
    });

    describe('admin provisioning refusals carry the REST texts', () => {
      it('MAPPING_ALREADY_EXISTS keeps the existing mapping id', async () => {
        respond = () => methodError('MAPPING_ALREADY_EXISTS', { existingMappingId: mappingId });

        const error = await service.createAdminProvisioning(target, source).catch(e => e);

        expect(error).toBeInstanceOf(IdentityMethodError);
        expect(error.message).toBe('A mapping for this source user already exists');
        expect(error.parameters['existingMappingId']).toBe(mappingId);
        httpMock.expectNone(() => true);
      });

      it('TENANT_INITIALIZING and MAPPING_NOT_FOUND', async () => {
        respond = () => methodError('TENANT_INITIALIZING');
        expect((await service.provisionCurrentUser(target).catch(e => e)).message)
          .toBe(`Tenant '${target}' is still initializing. Please try again shortly.`);

        respond = () => methodError('MAPPING_NOT_FOUND');
        expect((await service.deleteAdminProvisioning(target, mappingId).catch(e => e)).message)
          .toBe(`Mapping '${mappingId}' not found in tenant '${target}'.`);
      });
    });

    describe('cross-tenant grant refusals become the same CrossTenantGrantError as on REST', () => {
      it('MAPPING_ALREADY_EXISTS', async () => {
        respond = () => methodError('MAPPING_ALREADY_EXISTS', { existingMappingId: mappingId });

        const error = await service.createExternalTenantUserMapping(source).catch(e => e);

        expect(error).toBeInstanceOf(CrossTenantGrantError);
        expect(error.kind).toBe('ExternalTenantUserMappingAlreadyExists');
        expect(error.status).toBe(409);
        expect(error.existingMappingId).toBe(mappingId);
        httpMock.expectNone(() => true);
      });

      it('UNKNOWN_GROUP with the group ids', async () => {
        respond = () => methodError('UNKNOWN_GROUP', { unknownGroupIds: `${groupId},${childId}` });

        const error = await service.createExternalTenantUserMapping({ ...source, groupIds: [groupId, childId] })
          .catch(e => e);

        expect(error.kind).toBe('UnknownGroup');
        expect(error.unknownGroupIds).toEqual([groupId, childId]);
      });

      it('SOURCE_TENANT_NOT_PERMITTED', async () => {
        respond = () => methodError('SOURCE_TENANT_NOT_PERMITTED');

        expect((await service.createExternalTenantUserMapping(source).catch(e => e)).kind).toBe('SourceTenantNotPermitted');
      });

      it('METHOD_FORBIDDEN of the role change guard and any other', async () => {
        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'last-administrator' });
        const lastAdmin = await service.deleteExternalTenantUserMapping(mappingId).catch(e => e);
        expect(lastAdmin.kind).toBe('RoleChangeRefused');
        expect(lastAdmin.status).toBe(409);
        expect(lastAdmin.problemCode).toBe('last-administrator');

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'role-not-held', roleNames: 'TenantManagement,UserManagement' });
        const notHeld = await service.createExternalTenantUserMapping(source).catch(e => e);
        expect(notHeld.kind).toBe('RoleChangeRefused');
        expect(notHeld.roleNames).toEqual(['TenantManagement', 'UserManagement']);

        respond = () => methodError('METHOD_FORBIDDEN', { reason: 'missing-role' });
        expect((await service.createExternalTenantUserMapping(source).catch(e => e)).kind).toBe('Forbidden');
        httpMock.expectNone(() => true);
      });

      it('an untyped refusal stays an IdentityMethodError', async () => {
        respond = () => methodError('METHOD_TARGET_NOT_FOUND');

        const error = await service.deleteExternalTenantUserMapping(mappingId).catch(e => e);

        expect(error).toBeInstanceOf(IdentityMethodError);
        expect(error.message).toBe(`Mapping '${mappingId}' not found.`);
      });
    });

    describe('fallback', () => {
      it('createExternalTenantUserMapping on REST sends the body as before and types its 409', async () => {
        respond = () => schemaMismatch();

        const call = service.createExternalTenantUserMapping({ ...source, roleIds: [roleA], groupIds: null }).catch(e => e);
        const request = await expectRequest('POST', `${api}externalTenantUserMappings`);
        expect(request.request.body).toEqual({ ...source, roleIds: [roleA] });
        request.flush({ code: 'ExternalTenantUserMappingAlreadyExists', existingMappingId: mappingId, title: 'exists' },
          { status: 409, statusText: 'Conflict' });

        const error = await call;
        expect(error).toBeInstanceOf(CrossTenantGrantError);
        expect(error.kind).toBe('ExternalTenantUserMappingAlreadyExists');
        expect(info).toHaveBeenCalledTimes(1);
      });

      it('provisionCurrentUser falls back on METHOD_HANDLER_NOT_AVAILABLE and returns the REST answer', async () => {
        respond = () => methodError(METHOD_HANDLER_NOT_AVAILABLE_CODE);

        const call = service.provisionCurrentUser(target);
        (await expectRequest('POST', `${api}adminProvisioning/${target}/provisionCurrentUser`)).flush(mapping);

        expect(await call).toEqual(mapping);
      });
    });
  });

  describe('roles', () => {
    it('createRole runs CreateRole, no request reaches the deprecated REST endpoint', async () => {
      respond = () => ok({ systemIdentityRoles: { createRole: { invocationId: 'i', result: roleA } } });

      await service.createRole({ id: '', name: 'Auditors' });

      expect(calls.map(c => c.operationName)).toEqual(['identityRoleCreateRole']);
      expect(calls[0].variables).toEqual({ input: { name: 'Auditors' } });
      httpMock.expectNone(() => true);
    });

    it('updateRole reads the rtId by name and runs UpdateRole on it', async () => {
      const call = service.updateRole('Auditors', { id: roleA, name: 'Reviewers' });
      (await expectRequest('GET', `${api}roles/names/Auditors`)).flush({ id: roleA, name: 'Auditors' });
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityRoleUpdateRole']);
      expect(calls[0].variables).toEqual({ rtId: roleA, input: { name: 'Reviewers' } });
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('deleteRole reads the rtId by name and runs DeleteRole on it', async () => {
      const call = service.deleteRole('Auditors');
      (await expectRequest('GET', `${api}roles/names/Auditors`)).flush({ id: roleA, name: 'Auditors' });
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityRoleDeleteRole']);
      expect(calls[0].variables).toEqual({ rtId: roleA });
    });

    it('an unknown role is METHOD_TARGET_NOT_FOUND with the REST text, nothing is written', async () => {
      const call = service.deleteRole('Ghost').catch(e => e);
      (await expectRequest('GET', `${api}roles/names/Ghost`)).flush(null, { status: 404, statusText: 'Not Found' });

      const error = await call;
      expect(error).toBeInstanceOf(IdentityMethodError);
      expect(error.code).toBe('METHOD_TARGET_NOT_FOUND');
      expect(error.message).toBe('Role \'Ghost\' not found.');
      expect(calls).toEqual([]);
    });

    it('ROLE_ALREADY_EXISTS with the REST text', async () => {
      respond = () => methodError('ROLE_ALREADY_EXISTS');

      const error = await service.createRole({ id: '', name: 'Auditors' }).catch(e => e);

      expect(error.message).toBe('Role name \'Auditors\' is already taken.');
      httpMock.expectNone(() => true);
    });

    it('falls back to REST on a schema without the method, with the role name in the route', async () => {
      respond = () => schemaMismatch();

      const call = service.updateRole('Auditors', { id: roleA, name: 'Reviewers' });
      (await expectRequest('GET', `${api}roles/names/Auditors`)).flush({ id: roleA, name: 'Auditors' });
      const request = await expectRequest('PUT', `${api}roles/Auditors`);
      expect(request.request.body).toEqual({ id: roleA, name: 'Reviewers' });
      request.flush(null);
      await call;
    });
  });
});
