import { InjectionToken } from '@angular/core';
import {
  DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES,
  RuntimeBrowserCreateBaseTypes,
  RuntimeBrowserMessages,
} from './runtime-browser.model';

/**
 * Injection token for RuntimeBrowser messages.
 * Provide this at route or component level to override default English messages (e.g. for i18n).
 */
export const RUNTIME_BROWSER_MESSAGES = new InjectionToken<RuntimeBrowserMessages>(
  'RUNTIME_BROWSER_MESSAGES',
);

/**
 * Injection token for the create filter of the Runtime Browser (AB#10542), read by
 * RuntimeBrowserPageComponent. Default: the Basic tree types (DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES).
 * Provide `null` at route level to let the create action offer every non-abstract type of the
 * tenant (created at root level, no parent association) - for tenants without the Basic model,
 * such as a generic data app.
 */
export const RUNTIME_BROWSER_CREATE_BASE_TYPES = new InjectionToken<RuntimeBrowserCreateBaseTypes | null>(
  'RUNTIME_BROWSER_CREATE_BASE_TYPES',
  { providedIn: 'root', factory: () => DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES },
);
