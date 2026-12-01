import {TestBed} from '@angular/core/testing';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';

import {routes, startRoute} from './app.routes';

// AB#10273: the start route opens the default tenant's Runtime Browser in data-app mode
describe('startRoute', () => {
  function start(defaultTenant: string | null): string {
    TestBed.configureTestingModule({
      providers: [{provide: CONFIGURATION_SERVICE, useValue: {defaultTenant, config: {}}}]
    });
    return TestBed.runInInjectionContext(() => startRoute());
  }

  it('opens the Runtime Browser of the default tenant', () => {
    expect(start('starter-1')).toBe('/starter-1/demos/runtime-browser');
  });

  it('opens the system tenant without a default tenant', () => {
    expect(start(null)).toBe('/octosystem');
  });

  it('is the redirect of the empty path', () => {
    expect(routes.find(r => r.path === '')?.redirectTo).toBe(startRoute);
  });
});
