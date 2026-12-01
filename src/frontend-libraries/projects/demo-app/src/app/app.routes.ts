import {Routes} from '@angular/router';
import {authorizeChildGuard, TENANT_MISMATCH_PATH, TenantMismatchComponent} from '@meshmakers/shared-auth';
import {TenantComponent} from './tenant.component';
import {DATA_PATH, dataAppOnly, injectDefaultTenant, platformUnreachable} from './data-app-mode';

/**
 * The start route. In data-app mode (a configured default tenant) it is that tenant's data
 * (`/<tenant>/data`), otherwise the system tenant as before.
 */
export function startRoute(): string {
  const tenant = injectDefaultTenant();
  return tenant ? `/${tenant}/${DATA_PATH}` : '/octosystem';
}

export const routes: Routes = [
  // The platform could not be reached at start-up: nothing is routed, the app shows the
  // connection-error panel (AppComponent) and no guard starts a sign-in against a missing issuer.
  {path: '**', canMatch: [platformUnreachable], children: []},
  {path: '', redirectTo: startRoute, pathMatch: 'full'},
  // Shown by authorizeGuard when the token belongs to another tenant than the route. The data app
  // shows its own translated no-access panel; the demo app the library's screen.
  {
    path: `:tenantId/${TENANT_MISMATCH_PATH}`,
    canMatch: [dataAppOnly],
    loadComponent: () => import('./status/no-access.component').then(m => m.NoAccessComponent),
  },
  {path: `:tenantId/${TENANT_MISMATCH_PATH}`, component: TenantMismatchComponent},
  {
    path: ':tenantId',
    component: TenantComponent,
    canActivateChild: [authorizeChildGuard],
    loadChildren: () =>
      import('./tenants/tenant.routes').then(m => m.routes)
  }
];
