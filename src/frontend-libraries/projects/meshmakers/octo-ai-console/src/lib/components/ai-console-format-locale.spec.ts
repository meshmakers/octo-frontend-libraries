import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE, MM_LANGUAGE } from '@meshmakers/shared-ui';
import { injectAiConsoleFormatLocale } from './ai-console.messages';

/** AB#11195: the AI console formats in the host format locale, else the checked host language, else 'en'. */
describe('injectAiConsoleFormatLocale (AB#11195)', () => {
  it('takes the host format locale first', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_FORMAT_LOCALE, useValue: signal('en-GB') },
        { provide: MM_LANGUAGE, useValue: signal('de') },
      ],
    });
    expect(TestBed.runInInjectionContext(() => injectAiConsoleFormatLocale())()).toBe('en-GB');
  });

  it('falls back to the host language when the format locale is missing or invalid', () => {
    const formatLocale = signal<string | null>('not a locale');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_FORMAT_LOCALE, useValue: formatLocale },
        { provide: MM_LANGUAGE, useValue: signal('de') },
      ],
    });
    const locale = TestBed.runInInjectionContext(() => injectAiConsoleFormatLocale());
    expect(locale()).toBe('de');
    formatLocale.set(null);
    expect(locale()).toBe('de');
  });

  it('uses the host language without MM_FORMAT_LOCALE', () => {
    TestBed.configureTestingModule({ providers: [{ provide: MM_LANGUAGE, useValue: signal('de') }] });
    expect(TestBed.runInInjectionContext(() => injectAiConsoleFormatLocale())()).toBe('de');
  });

  it('never hands a language Intl rejects to Intl and falls back to en', () => {
    const language = signal('de AT');
    TestBed.configureTestingModule({ providers: [{ provide: MM_LANGUAGE, useValue: language }] });
    const locale = TestBed.runInInjectionContext(() => injectAiConsoleFormatLocale());
    expect(locale()).toBe('en');
    language.set('');
    expect(locale()).toBe('en');
  });

  it('is en without any host provider', () => {
    TestBed.configureTestingModule({});
    expect(TestBed.runInInjectionContext(() => injectAiConsoleFormatLocale())()).toBe('en');
  });
});
