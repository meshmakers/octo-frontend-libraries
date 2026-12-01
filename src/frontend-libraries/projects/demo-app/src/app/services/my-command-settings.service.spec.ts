import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { MyCommandSettingsService } from './my-command-settings.service';
import { TenantService } from './tenant.service';
import { CONFIGURATION_SERVICE } from '@meshmakers/octo-services';
import { AuthorizeService } from '@meshmakers/shared-auth';
import { TranslateService } from '@ngx-translate/core';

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
        { provide: AuthorizeService, useValue: mockAuthorizeService },
        { provide: TranslateService, useValue: { instant: (key: string) => `t:${key}` } }
      ]
    });
    service = TestBed.inject(MyCommandSettingsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('offers one rail area "Demos" with the demo pages as tabs without a default tenant', () => {
    const items = service.commandItems;

    expect(items.map(i => i.id)).toEqual(['area-demos']);
    expect(items[0].text).toBe('t:NAV.DEMOS');
    const tabs = items[0].children!.map(i => i.id);
    expect(tabs).toContain('demos-cockpit');
    expect(tabs).toContain('demos-process-designer');
    expect(tabs).toContain('demos-demos');
    expect(tabs).not.toContain('area-data');
  });

  it('keeps the demo pages below the Demos tab', () => {
    const demos = service.commandItems[0].children!.find(i => i.id === 'demos-demos')!;

    expect(demos.children!.map(i => i.id)).toContain('demos-runtime-browser');
  });

  it('offers only the rail area "Data" in data-app mode', () => {
    mockConfigurationService.defaultTenant = 'starter-1';

    const items = service.commandItems;

    expect(items.map(i => i.id)).toEqual(['area-data']);
    expect(items[0].text).toBe('t:NAV.DATA');
    expect(items[0].children).toBeUndefined();
  });

  it('links the data of the current tenant in data-app mode', async () => {
    mockConfigurationService.defaultTenant = 'starter-1';

    const link = service.commandItems[0].link as unknown as () => Promise<string>;

    expect(await link()).toBe('/test-tenant/data');
  });
});
