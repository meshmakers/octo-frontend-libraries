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
import { ckMethodOrRestErrorMessageOf } from '../shared/ck-method-fallback';
import { ClientDto } from '../shared/clientDto';
import { IdentityProviderDto, IdentityProviderType } from '../shared/identityProviderDto';

/**
 * AB#10949, second wave: clients (CRUD, roles, mirrors, overlay clean-up), identity providers, e-mail domain group rules,
 * data permissions and policies run their CK methods through GraphQL; a schema without the method or
 * METHOD_HANDLER_NOT_AVAILABLE falls back to REST, every other method error reaches the caller with the text of the
 * replaced REST endpoint and is never retried through REST. A real Apollo client runs against a scripted link.
 */
describe('IdentityService admin CK methods, wave 2 (AB#10949)', () => {
  const issuer = 'https://identity.example.com/';
  const tenant = 'tenant-a';
  const api = `${issuer}${tenant}/v1/`;
  const clientRtId = '65f0c0ffee65f0c0ffee6501';
  const roleA = '65f0c0ffee65f0c0ffee65a1';
  const roleB = '65f0c0ffee65f0c0ffee65b2';
  const providerRtId = '65f0c0ffee65f0c0ffee6502';
  const ruleRtId = '65f0c0ffee65f0c0ffee6503';
  const groupRtId = '65f0c0ffee65f0c0ffee6504';
  const permissionRtId = '65f0c0ffee65f0c0ffee6505';
  const policyRtId = '65f0c0ffee65f0c0ffee6506';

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
  const schemaMismatch = (): Observable<ApolloLink.Result> => throwError(() => new ServerError('Response not successful', {
    response: new Response(null, { status: 400 }),
    bodyText: JSON.stringify({
      errors: [{
        message: 'Cannot query field \'createClient\' on type \'SystemIdentityClientMutations\'.',
        extensions: { code: 'FIELDS_ON_CORRECT_TYPE', codes: ['FIELDS_ON_CORRECT_TYPE'] }
      }]
    })
  }));
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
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
  /** Answers the client lookup `GET clients/{clientId}` of the method path. */
  async function flushClientLookup(clientId = 'svc'): Promise<void> {
    (await expectRequest('GET', `${api}clients/${clientId}`)).flush({ rtId: clientRtId, clientId });
  }
  const permissionLookup = (call: Call): Observable<ApolloLink.Result> | null =>
    call.operationName === 'identityDataPermissionByPermissionId'
      ? ok({ systemIdentityDataPermission: { items: [{ rtId: permissionRtId, permissionId: 'perm.read' }] } })
      : null;

  const client: ClientDto = {
    isEnabled: true, clientId: 'svc', clientName: 'Service', clientUri: '', clientSecret: '', requireClientSecret: false,
    allowedGrantTypes: ['client_credentials'], redirectUris: [], postLogoutRedirectUris: [], allowedCorsOrigins: [],
    allowedScopes: ['octo_api'], isOfflineAccessEnabled: false
  };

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

  describe('clients', () => {
    it('createClient runs CreateClient with the REST field mapping and no empty secret', async () => {
      respond = () => ok({ systemIdentityClients: { createClient: { invocationId: 'i', result: clientRtId } } });

      await service.createClient(client);

      expect(calls.map(c => c.operationName)).toEqual(['identityClientCreateClient']);
      expect(calls[0].variables).toEqual({
        input: {
          clientId: 'svc', enabled: true, clientName: 'Service', clientUri: '', allowedGrantTypes: ['client_credentials'],
          redirectUris: [], postLogoutRedirectUris: [], allowedCorsOrigins: [], allowedScopes: ['octo_api'],
          allowOfflineAccess: false, requireClientSecret: false
        }
      });
      expect(calls[0].context[OCTO_SILENT_ERRORS]).toBe(true);
      httpMock.expectNone(() => true);
    });

    it('createClient passes a given secret, CLIENT_ALREADY_EXISTS carries the REST text', async () => {
      respond = () => methodError('CLIENT_ALREADY_EXISTS');

      const error = await service.createClient({ ...client, clientSecret: 's3cr3t' }).catch(e => e);

      expect((calls[0].variables['input'] as Record<string, unknown>)['clientSecret']).toBe('s3cr3t');
      expect(error).toBeInstanceOf(IdentityMethodError);
      expect(ckMethodOrRestErrorMessageOf(error)).toBe('Client with id \'svc\' already exists.');
      httpMock.expectNone(() => true);
    });

    it('updateClient reads the rtId and resets missing scopes as REST does', async () => {
      const call = service.updateClient('svc', { ...client, allowedScopes: undefined as unknown as string[] });
      await flushClientLookup();
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientUpdateClient']);
      expect(calls[0].variables['rtId']).toBe(clientRtId);
      expect((calls[0].variables['input'] as Record<string, unknown>)['allowedScopes']).toEqual([]);
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('deleteClient of an unknown client is METHOD_TARGET_NOT_FOUND with the REST text, nothing is written', async () => {
      const call = service.deleteClient('ghost').catch(e => e);
      (await expectRequest('GET', `${api}clients/ghost`)).flush(null, { status: 404, statusText: 'Not Found' });

      const error = await call;
      expect(error.code).toBe('METHOD_TARGET_NOT_FOUND');
      expect(error.message).toBe('Client with id \'ghost\' does not exist.');
      expect(calls).toEqual([]);
    });

    it('deleteClient runs DeleteClient on the rtId', async () => {
      const call = service.deleteClient('svc');
      await flushClientLookup();
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientDeleteClient']);
      expect(calls[0].variables).toEqual({ rtId: clientRtId });
    });

    it('updateClientRoles resolves the role ids to names and runs SetRoles', async () => {
      respond = call => call.operationName === 'identityRoleNamesByIds'
        ? ok({ systemIdentityRole: { items: [{ rtId: roleB, name: 'B' }, { rtId: roleA, name: 'A' }] } })
        : ok({});

      const call = service.updateClientRoles('svc', [roleA, roleB]);
      await flushClientLookup();
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityRoleNamesByIds', 'identityClientSetRoles']);
      expect(calls[1].variables).toEqual({ rtId: clientRtId, input: { roleNames: ['A', 'B'] } });
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('addClientToRole runs AddRole; ROLE_NOT_FOUND carries the REST text', async () => {
      respond = () => methodError('ROLE_NOT_FOUND', { roleName: 'Ghost' });

      const call = service.addClientToRole('svc', 'Ghost').catch(e => e);
      await flushClientLookup();
      const error = await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientAddRole']);
      expect(calls[0].variables).toEqual({ rtId: clientRtId, input: { roleName: 'Ghost' } });
      expect(error.message).toBe('Role with name \'Ghost\' not found.');
    });

    it('removeRoleFromClient runs RemoveRole; an unknown role is a success, as on REST', async () => {
      respond = () => methodError('ROLE_NOT_FOUND', { roleName: 'Ghost' });

      const call = service.removeRoleFromClient('svc', 'Ghost');
      await flushClientLookup();
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientRemoveRole']);
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('a role change refused by the guard reaches the caller and is not retried through REST', async () => {
      respond = () => methodError('METHOD_FORBIDDEN', { reason: 'role-not-held', roleNames: 'AdminPanelManagement' });

      const call = service.addClientToRole('svc', 'AdminPanelManagement').catch(e => e);
      await flushClientLookup();
      const error = await call;

      expect(error).toBeInstanceOf(IdentityMethodError);
      expect(error.code).toBe('METHOD_FORBIDDEN');
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('provisionClientInExistingTenants runs ProvisionMirrors and returns the REST shape', async () => {
      respond = () => ok({
        systemIdentityClients: {
          provisionMirrors: { invocationId: 'i', result: { childTenantsConsidered: 3, newlyProvisioned: 2, alreadyPresent: 1 } }
        }
      });

      const call = service.provisionClientInExistingTenants('svc');
      await flushClientLookup();

      expect(await call).toEqual({ childTenantsConsidered: 3, newlyProvisioned: 2, alreadyPresent: 1 });
      expect(calls.map(c => c.operationName)).toEqual(['identityClientProvisionMirrors']);
      expect(calls[0].variables).toEqual({ rtId: clientRtId });
    });

    it('provisionClientInTenant runs ProvisionMirrorInTenant; AUTO_PROVISION_DISABLED carries the REST text', async () => {
      respond = () => methodError('AUTO_PROVISION_DISABLED');

      const call = service.provisionClientInTenant('svc', 'child-1').catch(e => e);
      await flushClientLookup();
      const error = await call;

      expect(calls[0].variables).toEqual({ rtId: clientRtId, input: { childTenantId: 'child-1' } });
      expect(error.message).toBe('Client \'svc\' is not flagged AutoProvisionInChildTenants. Set the flag first.');
    });

    it('unprovisionClientFromTenant runs RemoveMirror; MIRROR_NOT_FOUND carries the REST text', async () => {
      respond = () => methodError('MIRROR_NOT_FOUND');

      const call = service.unprovisionClientFromTenant('svc', 'child-1').catch(e => e);
      await flushClientLookup();
      const error = await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientRemoveMirror']);
      expect(error.message).toBe('No mirror tracked for client \'svc\' in child tenant \'child-1\'.');
    });

    it('setClientAutoProvisionInChildTenants runs SetMirrorAutoProvision', async () => {
      const call = service.setClientAutoProvisionInChildTenants('svc', true);
      await flushClientLookup();
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityClientSetMirrorAutoProvision']);
      expect(calls[0].variables).toEqual({ rtId: clientRtId, input: { enabled: true } });
      httpMock.expectNone(r => r.method !== 'GET');
    });

    describe('cleanOverlayEntries', () => {
      const result = {
        overlayName: null, clientsAffected: 1, totalEntriesRemoved: 2,
        clientResults: [{ clientId: 'svc', redirectUrisRemoved: 1, postLogoutRedirectUrisRemoved: 1, allowedCorsOriginsRemoved: 0 }]
      };

      it('runs CleanOverlayEntries in the route tenant and returns the REST shape', async () => {
        respond = () => ok({ systemIdentityClients: { cleanOverlayEntries: { invocationId: 'i', result } } });

        expect(await service.cleanOverlayEntries()).toEqual(result);
        expect(calls[0].variables).toEqual({ input: {} });
        httpMock.expectNone(() => true);
      });

      it('runs the method when the current tenant is named explicitly', async () => {
        respond = () => ok({ systemIdentityClients: { cleanOverlayEntries: { invocationId: 'i', result } } });

        await service.cleanOverlayEntries('dev', tenant);

        expect(calls[0].variables).toEqual({ input: { overlayName: 'dev' } });
        httpMock.expectNone(() => true);
      });

      it('keeps the REST call for another tenant (child-tenant backup, AB#10955): no method call with the parent token', async () => {
        const call = service.cleanOverlayEntries('dev', 'child-1');
        (await expectRequest('DELETE', `${issuer}child-1/v1/clients/cleanOverlayEntries?overlayName=dev`)).flush(result);

        expect(await call).toEqual(result);
        expect(calls).toEqual([]);
      });

      it('falls back to REST on METHOD_HANDLER_NOT_AVAILABLE', async () => {
        respond = () => methodError(METHOD_HANDLER_NOT_AVAILABLE_CODE);

        const call = service.cleanOverlayEntries();
        (await expectRequest('DELETE', `${api}clients/cleanOverlayEntries`)).flush(result);

        expect(await call).toEqual(result);
        expect(info).toHaveBeenCalledTimes(1);
      });
    });

    it('falls back to REST once on a schema without the method and stays on REST for the tenant', async () => {
      respond = () => schemaMismatch();

      const first = service.createClient(client);
      const request = await expectRequest('POST', `${api}clients`);
      expect(request.request.body).toEqual(client);
      request.flush(null);
      await first;

      const second = service.createClient(client);
      (await expectRequest('POST', `${api}clients`)).flush(null);
      await second;

      expect(calls.length).toBe(1);
      expect(info).toHaveBeenCalledTimes(1);
      expect(String(info.mock.calls[0][0])).not.toContain('svc');
    });
  });

  describe('identity providers', () => {
    const google: IdentityProviderDto = {
      $type: IdentityProviderType.Google, name: 'google', isEnabled: true, clientId: 'gid', clientSecret: 'gsecret',
      allowSelfRegistration: false
    };

    it('createIdentityProvider runs CreateIdentityProvider on the provider type and returns the stored provider', async () => {
      respond = () => ok({ systemIdentityGoogleIdentityProviders: { createIdentityProvider: { invocationId: 'i', result: providerRtId } } });

      const call = service.createIdentityProvider(google);
      (await expectRequest('GET', `${api}identityproviders/${providerRtId}`))
        .flush({ identityProviders: [{ ...google, clientSecret: null, rtId: providerRtId }] });

      expect((await call)?.rtId).toBe(providerRtId);
      expect(calls.map(c => c.operationName)).toEqual(['identityGoogleIdentityProviderCreate']);
      expect(calls[0].variables).toEqual({
        input: { name: 'google', enabled: true, allowSelfRegistration: false, clientId: 'gid', clientSecret: 'gsecret' }
      });
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('updateIdentityProvider maps the LDAP fields and keeps the stored secret', async () => {
      await service.updateIdentityProvider(providerRtId, {
        $type: IdentityProviderType.OpenLdap, name: 'ldap', isEnabled: true, host: 'ldap.local', port: 389, useTls: false,
        userBaseDn: 'dc=x', userNameAttribute: 'uid', clientSecret: ''
      });

      expect(calls.map(c => c.operationName)).toEqual(['identityOpenLdapIdentityProviderUpdate']);
      expect(calls[0].variables).toEqual({
        rtId: providerRtId,
        input: { name: 'ldap', enabled: true, host: 'ldap.local', port: 389, useTls: false, userBaseDn: 'dc=x', userNameAttribute: 'uid' }
      });
      httpMock.expectNone(() => true);
    });

    it('deleteIdentityProvider reads the type and runs DeleteIdentityProvider on it', async () => {
      const call = service.deleteIdentityProvider(providerRtId);
      (await expectRequest('GET', `${api}identityproviders/${providerRtId}`))
        .flush({ identityProviders: [{ $type: IdentityProviderType.MicrosoftAzureAd, rtId: providerRtId, isEnabled: true }] });
      await call;

      expect(calls.map(c => c.operationName)).toEqual(['identityAzureEntraIdIdentityProviderDelete']);
      expect(calls[0].variables).toEqual({ rtId: providerRtId });
      httpMock.expectNone(r => r.method !== 'GET');
    });

    it('IDENTITY_PROVIDER_ALREADY_EXISTS and the name rule carry the REST texts', async () => {
      respond = () => methodError('IDENTITY_PROVIDER_ALREADY_EXISTS');
      expect((await service.createIdentityProvider(google).catch(e => e)).message).toBe('Name must be unique');

      respond = () => methodError('METHOD_VALIDATION_FAILED', { field: 'name' });
      expect((await service.createIdentityProvider(google).catch(e => e)).message).toContain('The Name may only contain');
      httpMock.expectNone(() => true);
    });

    it('a DTO without a known type uses REST', async () => {
      const call = service.createIdentityProvider({ name: 'x', isEnabled: true });
      (await expectRequest('POST', `${api}identityproviders`)).flush({ name: 'x', isEnabled: true });
      await call;

      expect(calls).toEqual([]);
    });
  });

  describe('e-mail domain group rules', () => {
    const rule = { emailDomainPattern: '*.example.com', targetGroupRtId: groupRtId, description: 'staff' };

    it('create runs the method and returns the stored rule', async () => {
      respond = () => ok({
        systemIdentityEmailDomainGroupRules: { createEmailDomainGroupRule: { invocationId: 'i', result: ruleRtId } }
      });

      const call = service.createEmailDomainGroupRule(rule);
      (await expectRequest('GET', `${api}emaildomaingrouprules/${ruleRtId}`)).flush({ ...rule, rtId: ruleRtId });

      expect((await call)?.rtId).toBe(ruleRtId);
      expect(calls[0].variables).toEqual({ input: rule });
    });

    it('update and delete run on the rule; a duplicate pattern carries the REST text', async () => {
      await service.updateEmailDomainGroupRule(ruleRtId, rule);
      await service.deleteEmailDomainGroupRule(ruleRtId);
      expect(calls.map(c => c.operationName))
        .toEqual(['identityEmailDomainGroupRuleUpdate', 'identityEmailDomainGroupRuleDelete']);
      expect(calls[0].variables).toEqual({ rtId: ruleRtId, input: rule });
      expect(calls[1].variables).toEqual({ rtId: ruleRtId });

      respond = () => methodError('EMAIL_DOMAIN_GROUP_RULE_ALREADY_EXISTS');
      expect((await service.updateEmailDomainGroupRule(ruleRtId, rule).catch(e => e)).message)
        .toBe('EmailDomainPattern must be unique');
      httpMock.expectNone(() => true);
    });
  });

  describe('data permissions and policies', () => {
    it('createDataPermission runs the method; a duplicate carries the REST text', async () => {
      await service.createDataPermission({ permissionId: 'perm.read', description: 'd', grantedRoleNames: [], policies: [] });
      expect(calls[0].operationName).toBe('identityDataPermissionCreate');
      expect(calls[0].variables).toEqual({ input: { permissionId: 'perm.read', description: 'd' } });

      respond = () => methodError('DATA_PERMISSION_ALREADY_EXISTS');
      const error = await service.createDataPermission({ permissionId: 'perm.read', grantedRoleNames: [], policies: [] })
        .catch(e => e);
      expect(error.message).toBe('Data permission \'perm.read\' already exists.');
      httpMock.expectNone(() => true);
    });

    it('deleteDataPermission reads the rtId by permission id and runs DeleteDataPermission', async () => {
      respond = call => permissionLookup(call) ?? ok({});

      await service.deleteDataPermission('perm.read');

      expect(calls.map(c => c.operationName)).toEqual(['identityDataPermissionByPermissionId', 'identityDataPermissionDelete']);
      expect(calls[0].variables).toEqual({
        fieldFilter: [{ attributePath: 'permissionId', operator: 'EQUALS', comparisonValue: 'perm.read' }]
      });
      expect(calls[1].variables).toEqual({ rtId: permissionRtId });
      httpMock.expectNone(() => true);
    });

    it('an unknown permission is METHOD_TARGET_NOT_FOUND with the REST text, nothing is written', async () => {
      respond = () => ok({ systemIdentityDataPermission: { items: [] } });

      const error = await service.grantDataPermissionToRole('ghost', 'Readers').catch(e => e);

      expect(error.code).toBe('METHOD_TARGET_NOT_FOUND');
      expect(error.message).toBe('Data permission \'ghost\' not found.');
      expect(calls.map(c => c.operationName)).toEqual(['identityDataPermissionByPermissionId']);
    });

    it('createDataPolicy maps scope and mode and returns the new rtId', async () => {
      respond = call => permissionLookup(call)
        ?? ok({ systemIdentityDataPermissions: { createPolicy: { invocationId: 'i', result: policyRtId } } });

      const rtId = await service.createDataPolicy('perm.read',
        { targetCkTypeIds: ['TestModel/Asset'], actions: ['Read'], scope: 'OwnedOnly', enforcementMode: 'AuditOnly' });

      expect(rtId).toBe(policyRtId);
      expect(calls[1].variables).toEqual({
        rtId: permissionRtId,
        input: { targetCkTypeIds: ['TestModel/Asset'], actions: ['Read'], scope: 'OWNED_ONLY', enforcementMode: 'AUDIT_ONLY' }
      });
    });

    it('an invalid scope or mode is refused with the REST text before anything is sent', async () => {
      const policyError = await service.createDataPolicy('perm.read',
        { targetCkTypeIds: ['TestModel/Asset'], actions: [], scope: 'Some', enforcementMode: 'Enforce' }).catch(e => e);
      const modeError = await service.setDataPolicyEnforcementMode(policyRtId, 'Off').catch(e => e);

      expect(policyError.message).toBe('Scope must be All|OwnedOnly, EnforcementMode must be Enforce|AuditOnly.');
      expect(modeError.message).toBe('EnforcementMode must be Enforce|AuditOnly.');
      expect(calls).toEqual([]);
      httpMock.expectNone(() => true);
    });

    it('setDataPolicyEnforcementMode and deleteDataPolicy run on the policy', async () => {
      await service.setDataPolicyEnforcementMode(policyRtId, 'Enforce');
      await service.deleteDataPolicy(policyRtId);

      expect(calls.map(c => c.operationName)).toEqual(['identityDataPolicySetEnforcementMode', 'identityDataPolicyDelete']);
      expect(calls[0].variables).toEqual({ rtId: policyRtId, input: { enforcementMode: 'ENFORCE' } });
      expect(calls[1].variables).toEqual({ rtId: policyRtId });

      respond = () => methodError('METHOD_TARGET_NOT_FOUND');
      expect((await service.deleteDataPolicy(policyRtId).catch(e => e)).message).toBe(`Data policy '${policyRtId}' not found.`);
    });

    it('grant and revoke tolerate the no-op answers of REST, other refusals reach the caller', async () => {
      respond = call => permissionLookup(call) ?? methodError(
        call.operationName === 'identityDataPermissionGrantToRole' ? 'PERMISSION_ALREADY_GRANTED' : 'PERMISSION_NOT_GRANTED');
      await service.grantDataPermissionToRole('perm.read', 'Readers');
      await service.revokeDataPermissionFromRole('perm.read', 'Readers');
      expect(calls.filter(c => c.operationName !== 'identityDataPermissionByPermissionId').map(c => c.variables))
        .toEqual([
          { rtId: permissionRtId, input: { roleName: 'Readers' } },
          { rtId: permissionRtId, input: { roleName: 'Readers' } }
        ]);

      respond = call => permissionLookup(call) ?? methodError('METHOD_FORBIDDEN', { reason: 'data-permission' });
      const error = await service.grantDataPermissionToRole('perm.read', 'Readers').catch(e => e);
      expect(error.code).toBe('METHOD_FORBIDDEN');
      httpMock.expectNone(() => true);
    });

    it('falls back to REST on METHOD_HANDLER_NOT_AVAILABLE with the REST body', async () => {
      respond = () => methodError(METHOD_HANDLER_NOT_AVAILABLE_CODE);

      const call = service.setDataPolicyEnforcementMode(policyRtId, 'AuditOnly');
      const request = await expectRequest('PUT', `${api}dataPermissions/policies/${policyRtId}/enforcementMode`);
      expect(request.request.body).toBe('"AuditOnly"');
      request.flush(null);
      await call;
    });
  });
});
