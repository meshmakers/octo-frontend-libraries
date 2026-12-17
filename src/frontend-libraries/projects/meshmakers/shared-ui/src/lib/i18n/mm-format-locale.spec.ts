import { LOCALE_ID, signal } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import localeIt from '@angular/common/locales/it';
import { TestBed } from '@angular/core/testing';
import {
  MM_FORMAT_LOCALE,
  canonicalMmLocale,
  hasMmAngularLocaleData,
  injectMmFormatLocale,
  injectMmHostFormatLocale,
  resolveMmFormatLocale,
} from './mm-format-locale';

describe('mm-format-locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  describe('canonicalMmLocale', () => {
    it('canonicalises tags Intl accepts', () => {
      expect(canonicalMmLocale('en-us')).toBe('en-US');
      expect(canonicalMmLocale(' de_AT ')).toBe('de-AT');
      expect(canonicalMmLocale('en-GB')).toBe('en-GB');
    });

    it('rejects malformed tags and non-strings', () => {
      expect(canonicalMmLocale('de AT')).toBeNull();
      expect(canonicalMmLocale('')).toBeNull();
      expect(canonicalMmLocale(null)).toBeNull();
      expect(canonicalMmLocale(42)).toBeNull();
    });
  });

  describe('resolveMmFormatLocale', () => {
    it('takes a valid host locale', () => {
      expect(resolveMmFormatLocale('en-US', 'de-AT')).toBe('en-US');
      expect(resolveMmFormatLocale('de-AT', 'en-US')).toBe('de-AT');
    });

    it('falls back on a value Intl.getCanonicalLocales rejects', () => {
      expect(resolveMmFormatLocale('de AT', 'en-US')).toBe('en-US');
      expect(resolveMmFormatLocale(undefined, 'de-AT')).toBe('de-AT');
    });

    it('falls back on a locale without Angular locale data, so pipes never throw', () => {
      expect(hasMmAngularLocaleData('fr-FR')).toBe(false);
      expect(resolveMmFormatLocale('fr-FR', 'de-AT')).toBe('de-AT');
    });

    it('does not cache a missing locale: data registered later is found', () => {
      expect(hasMmAngularLocaleData('it-IT')).toBe(false);
      registerLocaleData(localeIt, 'it-IT');
      expect(hasMmAngularLocaleData('it-IT')).toBe(true);
      expect(resolveMmFormatLocale('it-IT', 'de-AT')).toBe('it-IT');
    });
  });

  describe('injectMmFormatLocale', () => {
    it('is LOCALE_ID without MM_FORMAT_LOCALE (behaviour before AB#11195)', () => {
      TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de-AT' }] });
      const locale = TestBed.runInInjectionContext(() => injectMmFormatLocale());
      expect(locale()).toBe('de-AT');
      expect(TestBed.runInInjectionContext(() => injectMmHostFormatLocale())()).toBeNull();
    });

    it('follows the host signal without a reload and falls back to LOCALE_ID on an invalid value', () => {
      const host = signal<string | null>('en-US');
      TestBed.configureTestingModule({
        providers: [
          { provide: LOCALE_ID, useValue: 'de-AT' },
          { provide: MM_FORMAT_LOCALE, useValue: host },
        ],
      });
      const locale = TestBed.runInInjectionContext(() => injectMmFormatLocale());
      expect(locale()).toBe('en-US');
      host.set('de-AT');
      expect(locale()).toBe('de-AT');
      host.set('not a locale');
      expect(locale()).toBe('de-AT');
      host.set(null);
      expect(locale()).toBe('de-AT');
    });

    it('treats a throwing host signal as no value', () => {
      TestBed.configureTestingModule({
        providers: [
          { provide: LOCALE_ID, useValue: 'en-US' },
          {
            provide: MM_FORMAT_LOCALE,
            useValue: () => {
              throw new Error('broken host');
            },
          },
        ],
      });
      expect(TestBed.runInInjectionContext(() => injectMmFormatLocale())()).toBe('en-US');
    });
  });
});
