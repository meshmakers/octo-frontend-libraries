import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { MyCommandSettingsService } from './my-command-settings.service';
import { TenantService } from './tenant.service';
import { CONFIGURATION_SERVICE } from '@meshmakers/octo-services';
import { AuthorizeService } from '@meshmakers/shared-auth';

describe('MyCommandSettingsService', () => {
  let service: MyCommandSettingsService;
  let mockConfigurationService: { defaultTenant: string | null; config: Record<string, string> };

  beforeEach(() => {
    const mockActivatedRoute = {
      firstChild: {
        params: of({ tenantId: 'test-tenant' })
      }
    };

    mockConfigurationService = {
      defaultTenant: null as string | null,
      config: {
        systemTenantId: 'system',
        issuer: 'http://localhost:5001/',
        botServices: 'http://localhost:5002/',
        assetServices: 'http://localhost:5000/',
        communicationServices: 'http://localhost:5003/',
        grafanaUrl: 'http://localhost:3000/',
        crateDbAdminUrl: 'http://localhost:4200/'
      }
    };

    const mockTenantService = {
      isModelAvailable: vi.fn().mockName('TenantService.isModelAvailable')
    };
    mockTenantService.isModelAvailable.mockResolvedValue(true);

    const mockAuthorizeService = {
      isInRole: vi.fn().mockName('AuthorizeService.isInRole')
    };
    mockAuthorizeService.isInRole.mockReturnValue(false);

    TestBed.configureTestingModule({
      providers: [
        MyCommandSettingsService,
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        { provide: CONFIGURATION_SERVICE, useValue: mockConfigurationService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: AuthorizeService, useValue: mockAuthorizeService }
      ]
    });
    service = TestBed.inject(MyCommandSettingsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  // AB#10273: data-app mode shows only the Runtime Browser; the demo menu stays unchanged otherwise
  async function visibleIds(): Promise<string[]> {
    const ids: string[] = [];
    for (const item of service.commandItems) {
      const visible = item.isVisible === undefined ? true
        : typeof item.isVisible === 'boolean' ? item.isVisible : await item.isVisible();
      if (visible && item.type !== 'separator') {
        ids.push(item.id as string);
      }
    }
    return ids;
  }

  it('shows the demo menu without a default tenant', async () => {
    const ids = await visibleIds();
    expect(ids).toContain('cockpit');
    expect(ids).toContain('demos');
    expect(ids).toContain('process-designer');
    expect(ids).not.toContain('data-app-runtime-browser');
  });

  it('shows only the Runtime Browser in data-app mode', async () => {
    mockConfigurationService.defaultTenant = 'starter-1';
    expect(await visibleIds()).toEqual(['data-app-runtime-browser']);
  });

  it('links the Runtime Browser of the current tenant', async () => {
    mockConfigurationService.defaultTenant = 'starter-1';
    const item = service.commandItems.find(i => i.id === 'data-app-runtime-browser')!;
    const link = item.link as unknown as () => Promise<string>;
    expect(await link()).toBe('/test-tenant/demos/runtime-browser');
  });
});
