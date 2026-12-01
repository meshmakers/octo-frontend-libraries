import {HttpErrorResponse} from '@angular/common/http';
import {TestBed} from '@angular/core/testing';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';
import {AuthorizeOptions, AuthorizeService} from '@meshmakers/shared-auth';
import {CommandService} from '@meshmakers/shared-services';
import {MessageListenerService} from '@meshmakers/shared-ui';

import {applyDataAppTenant, describeConnectionError, initServices} from './app.config';
import {AppLanguageService} from './i18n/app-language.service';

// A tenant's data app signs in to its own tenant, where its OIDC client is seeded.
describe('applyDataAppTenant', () => {
  it('sends logins to the default tenant in data-app mode', () => {
    const options = new AuthorizeOptions();

    applyDataAppTenant(options, {defaultTenant: 'starter-1'});

    expect(options.defaultTenantId).toBe('starter-1');
  });

  it('leaves the options alone without a default tenant', () => {
    const options = new AuthorizeOptions();

    applyDataAppTenant(options, {defaultTenant: null});

    expect(options.defaultTenantId).toBeUndefined();
  });
});

describe('describeConnectionError', () => {
  it('names the address that did not answer', () => {
    const error = new HttpErrorResponse({status: 0, url: 'https://platform.local/starter-1/_configuration'});

    expect(describeConnectionError(error)).toBe('No answer from https://platform.local/starter-1/_configuration');
  });

  it('names the HTTP status of a failed answer', () => {
    const error = new HttpErrorResponse({status: 503, url: 'https://platform.local/x'});

    expect(describeConnectionError(error)).toBe('HTTP 503 from https://platform.local/x');
  });

  it('falls back to the error message', () => {
    expect(describeConnectionError(new Error('boom'))).toBe('boom');
  });
});

describe('initServices', () => {
  function setup(loadConfig: () => Promise<void>, initializeAuth: () => Promise<void>) {
    const configuration = {
      defaultTenant: 'starter-1',
      config: {assetServices: 'https://platform.local/', issuer: 'https://identity.local/', clientId: 'app'},
      loadConfigAsync: vi.fn(loadConfig),
      setConnectionError: vi.fn(),
    };
    const authorize = {initialize: vi.fn(initializeAuth)};
    const command = {initialize: vi.fn(() => Promise.resolve())};
    const listener = {initialize: vi.fn()};
    TestBed.configureTestingModule({
      providers: [
        {provide: CONFIGURATION_SERVICE, useValue: configuration},
        {provide: AppLanguageService, useValue: {init: () => Promise.resolve()}},
        {provide: AuthorizeService, useValue: authorize},
        {provide: CommandService, useValue: command},
        {provide: MessageListenerService, useValue: listener},
      ]
    });
    return {configuration, authorize, command, listener};
  }

  it('starts the app when the platform answers', async () => {
    const {configuration, command, listener} = setup(() => Promise.resolve(), () => Promise.resolve());

    await TestBed.runInInjectionContext(() => initServices());

    expect(configuration.setConnectionError).not.toHaveBeenCalled();
    expect(command.initialize).toHaveBeenCalled();
    expect(listener.initialize).toHaveBeenCalled();
  });

  it('shows the connection error when the discovery document cannot be loaded', async () => {
    const {configuration, authorize} = setup(() => Promise.reject(new Error('offline')), () => Promise.resolve());

    await TestBed.runInInjectionContext(() => initServices());

    expect(configuration.setConnectionError).toHaveBeenCalledWith('offline');
    expect(authorize.initialize).not.toHaveBeenCalled();
  });

  it('shows the connection error when the identity provider cannot be reached', async () => {
    const {configuration, command} = setup(() => Promise.resolve(), () => Promise.reject(new Error('discovery failed')));

    await TestBed.runInInjectionContext(() => initServices());

    expect(configuration.setConnectionError).toHaveBeenCalledWith('discovery failed');
    expect(command.initialize).not.toHaveBeenCalled();
  });
});
