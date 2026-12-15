import { InjectionToken } from '@angular/core';

/**
 * User-facing texts of `@meshmakers/shared-auth`. The library has no translation dependency (it
 * builds before shared-ui): a host translates through the two optional tokens below and the package
 * files `i18n/en.json` / `i18n/de.json` (keys `MM.SHARED_AUTH.<AREA>.<member>`). Without a token
 * every text stays English. Placeholders use the `{name}` form of the `*_MESSAGES` defaults.
 *
 * A token takes a (partial) messages object — plain, or with getters over the current translation
 * (shared-ui `liveMessages`) — or a function / signal returning one. Provide a function that reads
 * the language signal for a live language switch of OnPush views, e.g.
 * `() => { language(); return messagesFromTranslate(TENANT_MISMATCH_MESSAGE_KEYS, (k) => translate.instant(k)); }`.
 * Missing, `undefined` or empty members keep the English default.
 */
export type SharedAuthMessagesSource<T> = T | (() => T | null | undefined);

/** Texts of the tenant mismatch screen (`mm-tenant-mismatch`). `{tenant}` is a tenant id. */
export interface TenantMismatchMessages {
  accessDeniedChip?: string;
  title?: string;
  signedInTo?: string;
  signedInElsewhere?: string;
  notMember?: string;
  sessionNotUsable?: string;
  signIn?: string;
  backTo?: string;
  noOtherTenants?: string;
  allowedTenants?: string;
}

/** English defaults of {@link TenantMismatchMessages}, mirrored in `i18n/en.json`. */
export const DEFAULT_TENANT_MISMATCH_MESSAGES: Required<TenantMismatchMessages> = {
  accessDeniedChip: 'Access denied',
  title: 'No access to tenant {tenant}',
  signedInTo: 'You are signed in to {tenant}.',
  signedInElsewhere: 'You are signed in to a different tenant.',
  notMember: 'Your account is not a member of {tenant}. Contact your administrator to request access.',
  sessionNotUsable: 'This session cannot be used for {tenant}. Sign in again to switch, or go back to a tenant you can use.',
  signIn: 'Sign in to {tenant}',
  backTo: 'Back to {tenant}',
  noOtherTenants: 'No other tenants available for this account.',
  allowedTenants: 'Your allowed tenants:',
};

/** Translation keys of {@link TenantMismatchMessages} (`MM.SHARED_AUTH.TENANT_MISMATCH.*`). */
export const TENANT_MISMATCH_MESSAGE_KEYS: Readonly<Record<keyof TenantMismatchMessages, string>> = keysOf(
  'TENANT_MISMATCH', DEFAULT_TENANT_MISMATCH_MESSAGES);

/** Optional host texts of the tenant mismatch screen. */
export const TENANT_MISMATCH_MESSAGES =
  new InjectionToken<SharedAuthMessagesSource<TenantMismatchMessages>>('TENANT_MISMATCH_MESSAGES');

/** Texts of the login section of the app bar (`mm-login-app-bar-section`, entry point `login-ui`). */
export interface LoginAppBarMessages {
  register?: string;
  login?: string;
  logout?: string;
  manageProfile?: string;
}

/** English defaults of {@link LoginAppBarMessages}, mirrored in `i18n/en.json`. */
export const DEFAULT_LOGIN_APP_BAR_MESSAGES: Required<LoginAppBarMessages> = {
  register: 'Register',
  login: 'Login',
  logout: 'Logout',
  manageProfile: 'Manage Profile',
};

/** Translation keys of {@link LoginAppBarMessages} (`MM.SHARED_AUTH.LOGIN_APP_BAR.*`). */
export const LOGIN_APP_BAR_MESSAGE_KEYS: Readonly<Record<keyof LoginAppBarMessages, string>> = keysOf(
  'LOGIN_APP_BAR', DEFAULT_LOGIN_APP_BAR_MESSAGES);

/** Optional host texts of the login section of the app bar. */
export const LOGIN_APP_BAR_MESSAGES =
  new InjectionToken<SharedAuthMessagesSource<LoginAppBarMessages>>('LOGIN_APP_BAR_MESSAGES');

/**
 * The texts in effect now: host members over the English defaults. Call it while rendering (it
 * reads a function or getter source again), so the texts follow a language switch.
 */
export function resolveSharedAuthMessages<T extends object>(
  source: SharedAuthMessagesSource<Partial<T>> | null | undefined,
  defaults: Required<T>,
): Required<T> {
  const host = typeof source === 'function' ? source() : source;
  const out = { ...defaults };
  if (host) {
    for (const member of Object.keys(defaults) as (keyof T)[]) {
      const value = host[member];
      if (typeof value === 'string' && value.length > 0) {
        out[member] = value as Required<T>[keyof T];
      }
    }
  }
  return out;
}

/** Replaces `{name}` placeholders; unknown names stay. */
export function formatSharedAuthMessage(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : match);
}

function keysOf<T extends object>(area: string, defaults: T): Readonly<Record<keyof T, string>> {
  return Object.fromEntries(Object.keys(defaults).map((m) => [m, `MM.SHARED_AUTH.${area}.${m}`])) as Record<keyof T, string>;
}
