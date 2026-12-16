import { InjectionToken, LOCALE_ID, Signal, computed, inject, signal } from '@angular/core';
import { formatNumber } from '@angular/common';

/**
 * Host-provided format locale of the `@meshmakers/*` libraries (AB#11195, Studio i18n slice S2).
 *
 * {@link MM_FORMAT_LOCALE} is the locale in which library components format dates and numbers
 * (`'en-US'`, `'en-GB'`, `'de-AT'`, …), as a signal: reading it inside a template or `computed()`
 * makes the formats follow a language switch without a reload. It is separate from
 * `MM_LANGUAGE` (the UI language of the texts, `'en'` / `'de'`): a host maps a language to a
 * concrete format locale (the Studio's D10: `en` → `en-US`, or `en-GB` for an en-GB browser;
 * `de` → `de-AT`).
 *
 * Optional — a host that provides nothing keeps today's behaviour: Angular's `LOCALE_ID`.
 *
 * ```ts
 * providers: [{ provide: MM_FORMAT_LOCALE, useFactory: () => inject(LanguageService).formatLocale }]
 * ```
 *
 * Library code reads it only through {@link injectMmFormatLocale} (or
 * {@link injectMmHostFormatLocale} / {@link resolveMmFormatLocale}), never directly: the helpers
 * validate the host value.
 */
export const MM_FORMAT_LOCALE = new InjectionToken<Signal<string | null | undefined>>('MM_FORMAT_LOCALE');

/**
 * The canonical form of a BCP 47 tag (`en-us` → `en-US`), or `null` when `Intl` rejects it
 * (`'de AT'`, `'xx-'`, a non-string, an empty string). `_` separators are accepted (`de_AT`).
 */
export function canonicalMmLocale(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const tag = value.trim().replace(/_/g, '-');
  if (tag === '') {
    return null;
  }
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? null;
  } catch {
    return null;
  }
}

const angularLocaleData = new Set<string>();

/**
 * Whether Angular's `formatDate` / `formatNumber` / `DatePipe` / `DecimalPipe` can format in
 * `locale`. Angular throws for a locale whose data the app did not register (`registerLocaleData`),
 * except that a missing region falls back to its language (`en-GB` → `en`). Only a positive answer
 * is cached: locale data the host registers later (for example lazily after a language switch) is
 * found on the next call.
 */
export function hasMmAngularLocaleData(locale: string): boolean {
  if (angularLocaleData.has(locale)) {
    return true;
  }
  try {
    formatNumber(0, locale);
  } catch {
    return false;
  }
  angularLocaleData.add(locale);
  return true;
}

/** The canonical locale of a host value when `Intl` accepts it and Angular has data for it, else `null`. */
function validMmFormatLocale(hostValue: unknown): string | null {
  const locale = canonicalMmLocale(hostValue);
  return locale !== null && hasMmAngularLocaleData(locale) ? locale : null;
}

/**
 * The format locale of a host value: the canonical host locale when `Intl` accepts it and Angular
 * has locale data for it, else `fallback` (normally `LOCALE_ID`) unchanged. So both `Intl` APIs
 * (`toLocaleString`, `Intl.NumberFormat`) and Angular's pipes can use the result without throwing.
 */
export function resolveMmFormatLocale(hostValue: unknown, fallback: string): string {
  return validMmFormatLocale(hostValue) ?? fallback;
}

/**
 * The host's validated format locale, or `null` without {@link MM_FORMAT_LOCALE} or with an
 * invalid value (injection context only). For libraries that keep their own fallback chain
 * (MeshBoard: `MESHBOARD_LANGUAGE`, then its fixed default) instead of `LOCALE_ID`.
 * A host signal that throws counts as "no host value" (fail-safe).
 */
export function injectMmHostFormatLocale(): Signal<string | null> {
  const host = inject(MM_FORMAT_LOCALE, { optional: true });
  if (!host) {
    return signal<string | null>(null).asReadonly();
  }
  return computed(() => {
    let value: unknown;
    try {
      value = host();
    } catch {
      value = undefined;
    }
    return validMmFormatLocale(value);
  });
}

/**
 * The library format locale as a signal (injection context only): the host's
 * {@link MM_FORMAT_LOCALE}, validated (see {@link resolveMmFormatLocale}), else `LOCALE_ID`.
 * Without the token it is a constant `LOCALE_ID` — the behaviour before AB#11195.
 */
export function injectMmFormatLocale(): Signal<string> {
  const localeId = inject(LOCALE_ID);
  if (!inject(MM_FORMAT_LOCALE, { optional: true })) {
    return signal(localeId).asReadonly();
  }
  const host = injectMmHostFormatLocale();
  return computed(() => host() ?? localeId);
}
