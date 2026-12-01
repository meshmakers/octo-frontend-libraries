import {inject} from '@angular/core';
import {Routes} from '@angular/router';
import {authorizeChildGuard, TENANT_MISMATCH_PATH, TenantMismatchComponent} from '@meshmakers/shared-auth';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';
import {TenantComponent} from './tenant.component';
import {AppConfigurationService} from './services/configuration.service';

/** AB#10273: the Runtime Browser of a tenant, the start page of the data app. */
export const RUNTIME_BROWSER_PATH = 'demos/runtime-browser';

/**
 * AB#10273: the start route. With a configured default tenant (data-app mode) it is that tenant's Runtime Browser,
 * otherwise the system tenant as before.
 */
export function startRoute(): string {
  const configuration = inject(CONFIGURATION_SERVICE) as AppConfigurationService;
  const tenant = configuration.defaultTenant;
  return tenant ? `/${tenant}/${RUNTIME_BROWSER_PATH}` : '/octosystem';
}

export const routes: Routes = [
  {path: '', redirectTo: startRoute, pathMatch: 'full'},
  // AB#6731: shown by authorizeGuard when the token belongs to another tenant than the route
  {path: `:tenantId/${TENANT_MISMATCH_PATH}`, component: TenantMismatchComponent},
  {
    path: ':tenantId',
    component: TenantComponent,
    canActivateChild: [authorizeChildGuard],
    loadChildren: () =>
      import('./tenants/tenant.routes').then(m => m.routes)
  }
];
