import {AuthorizeOptions} from '@meshmakers/shared-auth';

import {applyDataAppTenant} from './app.config';

// AB#10273: a tenant's data app signs in to its own tenant, where its OIDC client is seeded.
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
