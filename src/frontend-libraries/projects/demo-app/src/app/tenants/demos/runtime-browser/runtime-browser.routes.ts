import { inject } from '@angular/core';
import { Route, Routes } from '@angular/router';
import {
  createRuntimeBrowserRoutes,
  DEFAULT_RUNTIME_BROWSER_MESSAGES,
  RUNTIME_BROWSER_CREATE_BASE_TYPES,
  RUNTIME_BROWSER_MESSAGES,
  RuntimeBrowserMessages,
  RuntimeBrowserPageComponent,
} from '@meshmakers/octo-ui';
import { DATA_PATH, DATA_SPACE } from '../../../data-app-mode';
import { AppLanguageService } from '../../../i18n/app-language.service';
import { runtimeBrowserMessagesFor } from '../../../i18n/runtime-browser-messages.i18n';
import { RuntimeBrowserDemoComponent } from './runtime-browser-demo.component';

/** Breadcrumb labels of the data app: translation keys, resolved by the shell's breadcrumb line. */
export const DATA_CRUMB_KEY = 'NAV.DATA';
export const ENTITY_CRUMB_KEY = 'NAV.ENTITY_DETAILS';

/** Demo mode: the Runtime Browser as one of the demo pages (role AdminPanelManagement). */
export const routes: Route[] = [
  {
    path: '',
    component: RuntimeBrowserDemoComponent,
    children: createRuntimeBrowserRoutes({
      basePath: 'demos/runtime-browser',
      breadcrumbLabel: 'Runtime Browser',
      entityBreadcrumbLabel: 'Entity Details',
      pageComponent: RuntimeBrowserPageComponent,
    }),
  },
];

/** The Runtime Browser texts of the current language (English: library defaults). */
export function dataAppRuntimeBrowserMessages(): RuntimeBrowserMessages {
  return {
    ...DEFAULT_RUNTIME_BROWSER_MESSAGES,
    ...runtimeBrowserMessagesFor(inject(AppLanguageService).lang()),
  };
}

/**
 * Opens the Runtime Browser routes to every signed-in user of the tenant: the data app is the
 * tenant's own app, so it requires no admin role (`roles: []`, authorizeGuard); what a user sees is
 * decided by the platform's data permissions. Demo mode keeps the library's role.
 */
export function openToTenantUsers(browserRoutes: Routes): Routes {
  return browserRoutes.map((route) => ({ ...route, data: { ...route.data, roles: [] } }));
}

/**
 * Data-app mode: the tenant's data at `/<tenant>/data`, entity detail at `data/entity/:id`.
 * The create action offers every non-abstract type of the tenant (RUNTIME_BROWSER_CREATE_BASE_TYPES
 * null): a data app's tenant need not have the Basic model whose tree types the library defaults to
 * (AB#10542).
 */
export const dataRoutes: Routes = [
  {
    path: '',
    component: RuntimeBrowserDemoComponent,
    data: { space: DATA_SPACE },
    providers: [
      { provide: RUNTIME_BROWSER_MESSAGES, useFactory: dataAppRuntimeBrowserMessages },
      { provide: RUNTIME_BROWSER_CREATE_BASE_TYPES, useValue: null },
    ],
    children: openToTenantUsers(
      createRuntimeBrowserRoutes({
        basePath: DATA_PATH,
        breadcrumbLabel: DATA_CRUMB_KEY,
        entityBreadcrumbLabel: ENTITY_CRUMB_KEY,
        pageComponent: RuntimeBrowserPageComponent,
      }),
    ),
  },
];
