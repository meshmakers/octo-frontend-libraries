import { InjectionToken, inject } from '@angular/core';

/**
 * User-facing texts of the octo-services clients: upload and restore failures, job toasts and
 * progress, pipeline status errors, the frame of a failed GraphQL request without GraphQL errors
 * (an HTTP status such as 500, `OctoErrorLink`), the adapter secret rotation error, the notification recipient
 * error. Every member is optional, so a host may override single texts. Placeholders use `{name}`.
 *
 * octo-services must not import `@meshmakers/shared-ui` at runtime (AB#9650, initial bundle of every
 * app), so it cannot use `MM_TRANSLATE`. A host translates through {@link OCTO_SERVICES_MESSAGES}
 * with the keys {@link OCTO_SERVICES_MESSAGE_KEYS} of the package files `i18n/en.json` / `de.json`.
 * A message the server sends is never part of a text: it is passed as `{message}` and shown as sent.
 */
export interface OctoServicesMessages {
  uploadFailed?: string;
  uploadWithoutUrl?: string;
  restoreJobNotStarted?: string;
  pipelineStatusNotFound?: string;
  pipelineStatusFailed?: string;
  rotationWithoutResult?: string;
  downloadInitialized?: string;
  jobNotFound?: string;
  jobProgress?: string;
  unknownError?: string;
  recipientNotCreated?: string;
  requestFailed?: string;
}

/** English defaults, mirrored in `i18n/en.json`. */
export const DEFAULT_OCTO_SERVICES_MESSAGES: Required<OctoServicesMessages> = {
  uploadFailed: 'Upload failed: {message}',
  uploadWithoutUrl: 'Upload succeeded but no URL returned',
  restoreJobNotStarted: 'Failed to start restore job',
  pipelineStatusNotFound: 'No pipeline status found',
  pipelineStatusFailed: 'An error occurred',
  rotationWithoutResult: 'The rotation answered without a result; check the adapter\'s service account before retrying.',
  downloadInitialized: 'Operation completed. Download has been initialized.',
  jobNotFound: '{operation}: Job not found',
  jobProgress: 'Operation \'{status}\'. Please wait...',
  unknownError: 'Unknown error',
  recipientNotCreated: 'The recipient was not created',
  requestFailed: 'The request to the server failed.',
};

/**
 * Translation keys of the texts. A host with a translation store fills {@link OCTO_SERVICES_MESSAGES}
 * from them, e.g. with shared-ui's `liveMessages(OCTO_SERVICES_MESSAGE_KEYS, (k) => translate.instant(k))`.
 */
export const OCTO_SERVICES_MESSAGE_KEYS: Readonly<Record<keyof OctoServicesMessages, string>> = {
  uploadFailed: 'MM.OCTO_SERVICES.SERVICES.uploadFailed',
  uploadWithoutUrl: 'MM.OCTO_SERVICES.SERVICES.uploadWithoutUrl',
  restoreJobNotStarted: 'MM.OCTO_SERVICES.SERVICES.restoreJobNotStarted',
  pipelineStatusNotFound: 'MM.OCTO_SERVICES.SERVICES.pipelineStatusNotFound',
  pipelineStatusFailed: 'MM.OCTO_SERVICES.SERVICES.pipelineStatusFailed',
  rotationWithoutResult: 'MM.OCTO_SERVICES.SERVICES.rotationWithoutResult',
  downloadInitialized: 'MM.OCTO_SERVICES.SERVICES.downloadInitialized',
  jobNotFound: 'MM.OCTO_SERVICES.SERVICES.jobNotFound',
  jobProgress: 'MM.OCTO_SERVICES.SERVICES.jobProgress',
  unknownError: 'MM.OCTO_SERVICES.SERVICES.unknownError',
  recipientNotCreated: 'MM.OCTO_SERVICES.NOTIFICATIONS.recipientNotCreated',
  requestFailed: 'MM.OCTO_SERVICES.SERVICES.requestFailed',
};

/**
 * What a host provides: a (partial) messages object — plain, or with getters over the current
 * translation (`liveMessages`) — or a function / signal returning one. Missing, `undefined` or empty
 * members keep the English default.
 */
export type OctoServicesMessagesSource = OctoServicesMessages | (() => OctoServicesMessages | null | undefined);

/** Optional host texts of octo-services. Without it the English defaults apply. */
export const OCTO_SERVICES_MESSAGES = new InjectionToken<OctoServicesMessagesSource>('OCTO_SERVICES_MESSAGES');

/** The text of a member in effect now (host over English default), with `{name}` placeholders filled. */
export function resolveOctoServicesMessage(
  source: OctoServicesMessagesSource | null | undefined,
  member: keyof OctoServicesMessages,
  params?: Readonly<Record<string, string | number>> | null,
): string {
  const host = typeof source === 'function' ? source() : source;
  const given = host?.[member];
  const text = typeof given === 'string' && given.length > 0 ? given : DEFAULT_OCTO_SERVICES_MESSAGES[member];
  return params
    ? text.replace(/\{(\w+)\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match)
    : text;
}

/**
 * The text function of the library (injection context only, e.g. a service field). Call it when the
 * text is needed (when the error is raised or the toast shown), never store its result: a host source
 * with getters or a signal then follows a language switch.
 */
export function injectOctoServicesT(): (
  member: keyof OctoServicesMessages,
  params?: Readonly<Record<string, string | number>> | null,
) => string {
  const source = inject(OCTO_SERVICES_MESSAGES, { optional: true });
  return (member, params) => resolveOctoServicesMessage(source, member, params);
}
