import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';

import {AppConfigurationService} from './configuration.service';

describe('AppConfigurationService', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()]
  }));

  it('should be created', () => {
    const service = TestBed.inject(AppConfigurationService);
    expect(service).toBeTruthy();
  });

  // AB#10273: DEFAULT_TENANT switches the app into data-app mode
  describe('defaultTenant', () => {
    async function load(defaultTenant: string | undefined,
                        discoveryUrl = 'https://platform.example.test/octosystem/_configuration'): Promise<AppConfigurationService> {
      const service = TestBed.inject(AppConfigurationService);
      const http = TestBed.inject(HttpTestingController);
      const loading = service.loadConfigAsync();
      http.expectOne('/assets/config.json').flush({
        platformUri: 'https://platform.example.test',
        clientId: 'octo-data-app',
        redirectUri: 'https://app.example.test/',
        postLogoutRedirectUri: 'https://app.example.test/',
        defaultTenant
      });
      await new Promise(resolve => setTimeout(resolve));
      http.expectOne(discoveryUrl).flush({
        issuer: 'https://identity.example.test/',
        assetServices: 'https://assets.example.test/',
        systemTenantId: 'octosystem'
      });
      await loading;
      return service;
    }

    it('is read from config.json, and the discovery document is the tenant\'s own', async () => {
      const service = await load('Starter-1', 'https://platform.example.test/starter-1/_configuration');
      expect(service.defaultTenant).toBe('starter-1');
      expect(service.config.issuer).toBe('https://identity.example.test/');
    });

    it('reads the system tenant\'s discovery document without a default tenant', async () => {
      expect((await load(undefined)).defaultTenant).toBeNull();
    });

    it('is null when empty, missing or not substituted', async () => {
      expect((await load('')).defaultTenant).toBeNull();
    });

    it.each([
      [undefined],
      [''],
      ['   '],
      ['${DEFAULT_TENANT}'],
      ['../octosystem'],
      ['a/b'],
    ])('normalizes %s to null', (value) => {
      expect(AppConfigurationService.normalizeTenant(value)).toBeNull();
    });

    it('trims and lower-cases a tenant id', () => {
      expect(AppConfigurationService.normalizeTenant(' Starter_1-a ')).toBe('starter_1-a');
    });
  });
});
