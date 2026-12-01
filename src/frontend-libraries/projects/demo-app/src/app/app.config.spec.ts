import {HttpErrorResponse} from '@angular/common/http';
import {AuthorizeOptions} from '@meshmakers/shared-auth';

import {applyDataAppTenant, describeConnectionError} from './app.config';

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
