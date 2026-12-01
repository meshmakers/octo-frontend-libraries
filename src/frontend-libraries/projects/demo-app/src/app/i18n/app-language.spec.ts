import {TestBed} from '@angular/core/testing';
import {TranslateService} from '@ngx-translate/core';
import {of} from 'rxjs';
import {initialLanguage, LANGUAGE_STORAGE_KEY, supportedLanguage} from './app-language';
import {AppLanguageService} from './app-language.service';
import {RUNTIME_BROWSER_MESSAGES_DE, runtimeBrowserMessagesFor} from './runtime-browser-messages.i18n';

describe('initialLanguage', () => {
  it('follows the browser on the first visit', () => {
    expect(initialLanguage(null, ['de-AT', 'en-US'])).toBe('de');
  });

  it('skips browser languages the app has no texts for', () => {
    expect(initialLanguage(null, ['fr-FR', 'de'])).toBe('de');
  });

  it('falls back to English', () => {
    expect(initialLanguage(null, ['fr-FR'])).toBe('en');
    expect(initialLanguage(null, [])).toBe('en');
  });

  it('keeps the stored choice over the browser', () => {
    expect(initialLanguage('en', ['de-AT'])).toBe('en');
  });

  it('ignores a stored value it does not know', () => {
    expect(initialLanguage('xx', ['de'])).toBe('de');
  });

  it('reads the base language of a region code', () => {
    expect(supportedLanguage('DE_ch')).toBe('de');
    expect(supportedLanguage('')).toBeNull();
  });
});

describe('AppLanguageService', () => {
  let use: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    use = vi.fn(() => of({}));
    TestBed.configureTestingModule({
      providers: [{provide: TranslateService, useValue: {use}}]
    });
  });

  afterEach(() => localStorage.removeItem(LANGUAGE_STORAGE_KEY));

  it('loads the stored language and sets html lang', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'de');
    const service = TestBed.inject(AppLanguageService);

    await service.init();

    expect(service.lang()).toBe('de');
    expect(use).toHaveBeenCalledWith('de');
    expect(document.documentElement.lang).toBe('de');
  });

  it('ignores a switch to the current or an unknown language', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    const service = TestBed.inject(AppLanguageService);
    await service.init();

    service.change('en');
    service.change('fr');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });
});

describe('runtimeBrowserMessagesFor', () => {
  it('gives the German texts in German', () => {
    expect(runtimeBrowserMessagesFor('de')).toBe(RUNTIME_BROWSER_MESSAGES_DE);
    expect(RUNTIME_BROWSER_MESSAGES_DE.noEntitiesOfType).toBe('Noch keine Entitäten dieses Typs');
  });

  it('keeps the library texts in English and leaves the page title to the space header', () => {
    expect(runtimeBrowserMessagesFor('en')).toEqual({title: ''});
  });
});
