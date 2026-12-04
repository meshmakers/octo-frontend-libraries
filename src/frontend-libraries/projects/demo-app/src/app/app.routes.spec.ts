import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {Route, Router, provideRouter, Routes, UrlSegment, UrlTree} from '@angular/router';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';
import {Roles} from '@meshmakers/shared-auth';
import {RUNTIME_BROWSER_CREATE_BASE_TYPES} from '@meshmakers/octo-ui';

import {routes, startRoute} from './app.routes';
import {onlyDefaultTenant} from './data-app-mode';
import {routes as tenantRoutes} from './tenants/tenant.routes';
import {dataRoutes, openToTenantUsers, routes as demoBrowserRoutes} from './tenants/demos/runtime-browser/runtime-browser.routes';

describe('startRoute', () => {
  function start(defaultTenant: string | null): string {
    TestBed.configureTestingModule({
      providers: [{provide: CONFIGURATION_SERVICE, useValue: {defaultTenant, config: {}}}]
    });
    return TestBed.runInInjectionContext(() => startRoute());
  }

  it('opens the data of the default tenant in data-app mode', () => {
    expect(start('starter-1')).toBe('/starter-1/data');
  });

  it('opens the system tenant without a default tenant', () => {
    expect(start(null)).toBe('/octosystem');
  });

  it('is the redirect of the empty path', () => {
    expect(routes.find(r => r.path === '')?.redirectTo).toBe(startRoute);
  });
});

@Component({template: 'page'})
class PageStubComponent {}

/**
 * The tenant routes with every page replaced by a stub, so navigation runs without the real pages
 * (and without their services). Guards, redirects and canMatch stay as configured.
 */
function stubbed(list: Routes): Routes {
  return list.map((route): Route => {
    if (route.redirectTo !== undefined) {
      return route;
    }
    const {loadChildren, loadComponent: _component, component: _c, canDeactivate: _d, ...rest} = route;
    return loadChildren
      ? {...rest, component: PageStubComponent, children: [{path: '**', component: PageStubComponent}]}
      : {...rest, component: PageStubComponent};
  });
}

describe('tenant routes', () => {
  async function navigate(defaultTenant: string | null, url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        {provide: CONFIGURATION_SERVICE, useValue: {defaultTenant, config: {}, connectionError: () => null}},
        provideRouter([{path: ':tenantId', children: stubbed(tenantRoutes)}]),
      ]
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    return router.url;
  }

  it('opens the data on the tenant root in data-app mode', async () => {
    expect(await navigate('starter-1', '/starter-1')).toBe('/starter-1/data');
  });

  it('redirects the Runtime Browser of the demo app to the data in data-app mode', async () => {
    expect(await navigate('starter-1', '/starter-1/demos/runtime-browser')).toBe('/starter-1/data');
  });

  it('redirects an entity of the demo Runtime Browser to the entity detail in data-app mode', async () => {
    expect(await navigate('starter-1', '/starter-1/demos/runtime-browser/entity/abc')).toBe('/starter-1/data/entity/abc');
  });

  for (const page of ['cockpit', 'tenants', 'list-view', 'list-view-export', 'meshboard', 'process-designer',
    'symbol-library', 'data-mappings', 'demos/dialogs']) {
    it(`does not route the demo page ${page} in data-app mode`, async () => {
      expect(await navigate('starter-1', `/starter-1/${page}`)).toBe('/starter-1/data');
    });
  }

  it('opens the cockpit on the tenant root without a default tenant', async () => {
    expect(await navigate(null, '/octosystem')).toBe('/octosystem/cockpit');
  });

  it('routes the demo pages without a default tenant', async () => {
    expect(await navigate(null, '/octosystem/list-view')).toBe('/octosystem/list-view');
  });

  it('does not route the data page without a default tenant', async () => {
    TestBed.configureTestingModule({
      providers: [
        {provide: CONFIGURATION_SERVICE, useValue: {defaultTenant: null, config: {}, connectionError: () => null}},
        provideRouter([{path: ':tenantId', children: stubbed(tenantRoutes)}]),
      ]
    });
    const router = TestBed.inject(Router);

    await expect(router.navigateByUrl('/octosystem/data')).rejects.toThrow();
  });
});

describe('Runtime Browser roles', () => {
  function rolesOf(list: Routes): unknown[] {
    return list.flatMap(route => route.children ?? []).map(route => route.data?.['roles']);
  }

  it('opens the data routes to every signed-in user of the tenant', () => {
    const roles = rolesOf(dataRoutes);

    expect(roles.length).toBe(2);
    expect(roles).toEqual([[], []]);
  });

  it('does not restrict the create action of the data app to the Basic tree types (AB#10542)', () => {
    const provider = (dataRoutes[0].providers ?? []).find(
      p => (p as {provide?: unknown}).provide === RUNTIME_BROWSER_CREATE_BASE_TYPES
    ) as {useValue?: unknown} | undefined;

    expect(provider).toBeDefined();
    expect(provider?.useValue).toBeNull();
  });

  it('keeps the library default create filter on the demo Runtime Browser', () => {
    expect(demoBrowserRoutes[0].providers).toBeUndefined();
  });

  it('keeps the admin role on the demo Runtime Browser', () => {
    expect(rolesOf(demoBrowserRoutes)).toEqual([[Roles.AdminPanelManagement], [Roles.AdminPanelManagement]]);
  });

  it('leaves the other route data alone', () => {
    const opened = openToTenantUsers([{path: 'x', data: {roles: ['A'], breadcrumb: []}}]);

    expect(opened[0].data).toEqual({roles: [], breadcrumb: []});
  });
});

describe('platform unreachable', () => {
  it('routes nothing while the platform cannot be reached', async () => {
    TestBed.configureTestingModule({
      providers: [
        {provide: CONFIGURATION_SERVICE, useValue: {defaultTenant: 'starter-1', config: {}, connectionError: () => 'down'}},
        provideRouter([routes[0], {path: '**', component: PageStubComponent, data: {reached: true}}]),
      ]
    });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/starter-1/data');

    const matched = router.routerState.snapshot.root.firstChild;
    expect(matched?.data['reached']).toBeUndefined();
    expect(matched?.routeConfig?.canMatch).toEqual(routes[0].canMatch);
  });
});

describe('onlyDefaultTenant', () => {
  function match(defaultTenant: string | null, tenant: string): boolean | string {
    TestBed.configureTestingModule({
      providers: [
        {provide: CONFIGURATION_SERVICE, useValue: {defaultTenant, config: {}}},
        provideRouter([]),
      ]
    });
    const result = TestBed.runInInjectionContext(() => onlyDefaultTenant({}, [new UrlSegment(tenant, {})], {} as never)) as boolean | UrlTree;
    return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;
  }

  it('lets the data app open its own tenant', () => {
    expect(match('starter-1', 'Starter-1')).toBe(true);
  });

  it('sends another tenant to the data page of the default tenant in data-app mode', () => {
    expect(match('starter-1', 'other')).toBe('/starter-1/data');
  });

  it('lets the demo app open every tenant', () => {
    expect(match(null, 'other')).toBe(true);
  });

  it('guards the tenant routes', () => {
    expect(routes.filter(r => r.path?.startsWith(':tenantId')).map(r => r.canMatch?.includes(onlyDefaultTenant) ?? false))
      .toEqual([true, false, true]);
  });
});
