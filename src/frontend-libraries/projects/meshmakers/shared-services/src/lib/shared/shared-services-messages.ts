import { InjectionToken } from '@angular/core';

/**
 * User-facing texts of `@meshmakers/shared-services` (the generic toasts of `MmHttpErrorInterceptor`).
 * A message the server sends (a problem title, the middleware's denial reason, an API error message)
 * is never replaced: these texts are only the fallbacks when the server sends none.
 * Every member is optional, so a host may override single texts.
 */
export interface SharedServicesMessages {
  /** Toast when the backend cannot be reached (status 0) and the host provides no `ON_CONNECTION_LOST`. */
  connectionLost?: string;
  /** Toast of a 403 without a readable reason from the server. */
  accessDenied?: string;
  /** Headline of a rejected request (400/409) whose body carries no message. */
  requestRejected?: string;
}

/** English defaults, mirrored in `i18n/en.json` under `MM.SHARED_SERVICES.HTTP_ERRORS.*`. */
export const DEFAULT_SHARED_SERVICES_MESSAGES: Required<SharedServicesMessages> = {
  connectionLost: 'OctoMesh backend is not reachable. Please check if your network connection is working or contact your Administrator.',
  accessDenied: 'Access denied. You do not have permission to access this tenant or resource.',
  requestRejected: 'The request was rejected by the server.',
};

/**
 * Translation keys of the texts (the package files `i18n/en.json` / `i18n/de.json`). A host with a
 * translation store fills {@link SHARED_SERVICES_MESSAGES} from them, e.g. with shared-ui's
 * `liveMessages(SHARED_SERVICES_MESSAGE_KEYS, (k) => translate.instant(k))`.
 */
export const SHARED_SERVICES_MESSAGE_KEYS: Readonly<Record<keyof SharedServicesMessages, string>> = {
  connectionLost: 'MM.SHARED_SERVICES.HTTP_ERRORS.connectionLost',
  accessDenied: 'MM.SHARED_SERVICES.HTTP_ERRORS.accessDenied',
  requestRejected: 'MM.SHARED_SERVICES.HTTP_ERRORS.requestRejected',
};

/**
 * What a host provides: a (partial) messages object — plain, or with getters over the current
 * translation (`liveMessages`) — or a function / signal returning one. Members that are missing,
 * `undefined` or empty keep the English default.
 */
export type SharedServicesMessagesSource = SharedServicesMessages | (() => SharedServicesMessages | null | undefined);

/** Optional host texts of shared-services. Without it the English defaults apply. */
export const SHARED_SERVICES_MESSAGES = new InjectionToken<SharedServicesMessagesSource>('SHARED_SERVICES_MESSAGES');

/**
 * The texts in effect now: host members over the English defaults. Read it when a text is shown
 * (it reads a function or getter source again), never cache the result across a language switch.
 */
export function resolveSharedServicesMessages(
  source: SharedServicesMessagesSource | null | undefined,
): Required<SharedServicesMessages> {
  const host = typeof source === 'function' ? source() : source;
  const out = { ...DEFAULT_SHARED_SERVICES_MESSAGES };
  if (host) {
    for (const member of Object.keys(out) as (keyof SharedServicesMessages)[]) {
      const value = host[member];
      if (typeof value === 'string' && value.length > 0) {
        out[member] = value;
      }
    }
  }
  return out;
}
