import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { injectEntitySelectTexts } from './entity-select-texts';

describe('injectEntitySelectTexts — counted minimum-length hint (AB#6082)', () => {
  const language = signal('en');

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]
    });
  });

  it('is singular for one character and plural otherwise, with the count filled in', () => {
    const one = TestBed.runInInjectionContext(() => injectEntitySelectTexts(1));
    const fallback = TestBed.runInInjectionContext(() => injectEntitySelectTexts());

    expect(one.input().minCharactersHint).toBe('Type at least 1 character to search...');
    expect(fallback.input().minCharactersHint).toBe('Type at least 3 characters to search...');
    expect(one.input().advancedSearchLabel).toBe('Advanced Search...');
  });

  it('follows a language switch', () => {
    const one = TestBed.runInInjectionContext(() => injectEntitySelectTexts(1));

    language.set('de');
    expect(one.input().minCharactersHint).toBe('Geben Sie mindestens 1 Zeichen ein, um zu suchen...');
    expect(one.input().advancedSearchLabel).toBe('Erweiterte Suche...');

    language.set('en');
    expect(one.input().minCharactersHint).toBe('Type at least 1 character to search...');
  });
});
