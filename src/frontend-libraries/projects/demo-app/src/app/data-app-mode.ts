import { inject } from '@angular/core';
import { CanMatchFn, Router, UrlSegment } from '@angular/router';
import { CONFIGURATION_SERVICE } from '@meshmakers/octo-services';
import { AppConfigurationService } from './services/configuration.service';

/**
 * Data-app mode: the app runs as one tenant's data app when the configuration names a default
 * tenant (config key `defaultTenant`, `DEFAULT_TENANT` of the container). Then it offers only that
 * tenant's data (the Runtime Browser at `/<tenant>/data`); every demo page is unrouted. Without a
 * default tenant it is the developer showcase of the libraries ("Demos").
 */

/** Path of the Runtime Browser below the tenant in data-app mode. */
export const DATA_PATH = 'data';

/** Space id of the one rail area of the data app (`areaId(DATA_SPACE)`). */
export const DATA_SPACE = 'data';

/** Space id of the rail area of the demo pages. */
export const DEMOS_SPACE = 'demos';

/** The configured default tenant, null in demo mode. Injection context only. */
export function injectDefaultTenant(): string | null {
  return (inject(CONFIGURATION_SERVICE) as AppConfigurationService).defaultTenant ?? null;
}

/** Matches only in data-app mode. */
export const dataAppOnly: CanMatchFn = () => injectDefaultTenant() !== null;

/** Matches only in demo mode (no default tenant). */
export const demoOnly: CanMatchFn = () => injectDefaultTenant() === null;

/** Matches only while the platform could not be reached at start-up. */
export const platformUnreachable: CanMatchFn = () =>
  (inject(CONFIGURATION_SERVICE) as AppConfigurationService).connectionError() !== null;

/**
 * canMatch of the data app's redirects: in demo mode the route is skipped (false); in data-app mode
 * the URL goes to the default tenant's data page, plus the segments `suffix` picks (e.g. an entity
 * detail). A guard instead of `redirectTo`, because the router does not allow `redirectTo` next to
 * `canMatch`.
 */
export function toDataInDataApp(suffix: (segments: UrlSegment[]) => string[] = () => []): CanMatchFn {
  return (_route, segments) => {
    const tenant = injectDefaultTenant();
    return tenant ? inject(Router).createUrlTree(['/', tenant, DATA_PATH, ...suffix(segments)]) : false;
  };
}

/**
 * canMatch of the tenant routes: a data app shows only its own tenant. In data-app mode any other
 * tenant in the URL goes to the default tenant's data page; in demo mode every tenant matches.
 */
export const onlyDefaultTenant: CanMatchFn = (_route, segments) => {
  const tenant = injectDefaultTenant();
  if (!tenant || segments[0]?.path.toLowerCase() === tenant) {
    return true;
  }
  return inject(Router).createUrlTree(['/', tenant, DATA_PATH]);
};
