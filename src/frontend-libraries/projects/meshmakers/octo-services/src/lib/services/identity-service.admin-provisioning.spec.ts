import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { IdentityService } from './identity-service';
import { CONFIGURATION_SERVICE } from './configuration.service';
import { TENANT_ID_PROVIDER } from './tenant-provider';
import { AddInConfiguration } from '../shared/addInConfiguration';

/**
 * Admin Provisioning (`{issuer}{T}/v1/adminProvisioning/{target}`) is routed through the caller's tenant `T`,
 * never through a hard-coded `octosystem`. The tenant gate denies a user token on a route tenant other than the one it
 * was issued for, so an admin signed in to a non-system parent tenant got a 403 for every call. Which targets the caller
 * may address is decided by the backend from the token (`AdminProvisioningTargetScopeFilter`), not by this route.
 */
describe('IdentityService Admin Provisioning routes through the caller tenant', () => {
  const issuer = 'https://identity.example.com/';
  const config = { issuer } as AddInConfiguration;
  const target = 'child-a1';

  let service: IdentityService;
  let httpMock: HttpTestingController;

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  }

  function setup(tenantId: string | null | undefined): void {
    const providers: unknown[] = [
      provideHttpClient(withXhr()),
      provideHttpClientTesting(),
      IdentityService,
      { provide: CONFIGURATION_SERVICE, useValue: { config, loadConfigAsync: vi.fn() } }
    ];
    if (tenantId !== undefined) {
      providers.push({ provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve(tenantId) });
    }
    TestBed.configureTestingModule({ providers: providers as never[] });
    service = TestBed.inject(IdentityService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  /** Every Admin Provisioning call with the request it must send (method and path below the tenant base URL). */
  const calls: { name: string; method: string; path: string; run: (s: IdentityService) => Promise<unknown> }[] = [
    {
      name: 'getAdminProvisionedUsers', method: 'GET', path: `adminProvisioning/${target}`,
      run: s => s.getAdminProvisionedUsers(target)
    },
    {
      name: 'provisionCurrentUser', method: 'POST', path: `adminProvisioning/${target}/provisionCurrentUser`,
      run: s => s.provisionCurrentUser(target)
    },
    {
      name: 'createAdminProvisioning', method: 'POST', path: `adminProvisioning/${target}`,
      run: s => s.createAdminProvisioning(target, {
        sourceTenantId: 'parent-a', sourceUserId: 'u1', sourceUserName: 'admin', roleIds: []
      })
    },
    {
      name: 'createAdminProvisioningWithGroups', method: 'POST', path: `adminProvisioning/${target}/withGroups`,
      run: s => s.createAdminProvisioningWithGroups(target, {
        sourceTenantId: 'parent-a', sourceUserId: 'u1', sourceUserName: 'admin', groupIds: ['g1']
      })
    },
    {
      name: 'deleteAdminProvisioning', method: 'DELETE', path: `adminProvisioning/${target}/map-1`,
      run: s => s.deleteAdminProvisioning(target, 'map-1')
    },
    {
      name: 'getProvisioningSourceUsers', method: 'GET', path: `adminProvisioning/${target}/sourceUsers?take=20`,
      run: s => s.getProvisioningSourceUsers(target)
    },
    {
      name: 'getProvisioningRoles', method: 'GET', path: `adminProvisioning/${target}/roles`,
      run: s => s.getProvisioningRoles(target)
    },
    {
      name: 'getProvisioningGroups', method: 'GET', path: `adminProvisioning/${target}/groups`,
      run: s => s.getProvisioningGroups(target)
    }
  ];

  describe('signed in to a non-system parent tenant', () => {
    beforeEach(() => setup('parent-a'));

    for (const call of calls) {
      it(`${call.name} calls the caller tenant, not octosystem`, async () => {
        const promise = call.run(service);
        await settle();

        httpMock.expectNone(r => r.url.startsWith(`${issuer}octosystem/`));
        const req = httpMock.expectOne(`${issuer}parent-a/v1/${call.path}`);
        expect(req.request.method).toBe(call.method);
        req.flush(call.method === 'DELETE' ? null : []);
        await promise;
      });
    }
  });

  describe('signed in to octosystem', () => {
    beforeEach(() => setup('octosystem'));

    for (const call of calls) {
      it(`${call.name} still calls octosystem`, async () => {
        const promise = call.run(service);
        await settle();

        const req = httpMock.expectOne(`${issuer}octosystem/v1/${call.path}`);
        expect(req.request.method).toBe(call.method);
        req.flush(call.method === 'DELETE' ? null : []);
        await promise;
      });
    }
  });

  describe('without a tenant from the host', () => {
    it('falls back to octosystem when the host has no TENANT_ID_PROVIDER', async () => {
      setup(undefined);
      const promise = service.getAdminProvisionedUsers(target);
      await settle();

      httpMock.expectOne(`${issuer}octosystem/v1/adminProvisioning/${target}`).flush([]);
      await promise;
    });

    it('falls back to octosystem when the provider yields no tenant', async () => {
      setup(null);
      const promise = service.getAdminProvisionedUsers(target);
      await settle();

      httpMock.expectOne(`${issuer}octosystem/v1/adminProvisioning/${target}`).flush([]);
      await promise;
    });
  });

  it('sends nothing when no issuer is configured', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        IdentityService,
        { provide: CONFIGURATION_SERVICE, useValue: { config: {} as AddInConfiguration, loadConfigAsync: vi.fn() } },
        { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve('parent-a') }
      ]
    });
    service = TestBed.inject(IdentityService);
    httpMock = TestBed.inject(HttpTestingController);

    expect(await service.getAdminProvisionedUsers(target)).toBeNull();
    httpMock.expectNone(() => true);
  });
});
