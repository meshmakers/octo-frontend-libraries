import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { DEFAULT_RUNTIME_BROWSER_MESSAGES, injectRuntimeBrowserMessages } from './runtime-browser.model';
import {
  RuntimeBrowserTreeTextTarget,
  applyRuntimeBrowserTreeTexts,
  bindRuntimeBrowserTreeTexts,
} from './runtime-browser-tree-texts';

function target(): RuntimeBrowserTreeTextTarget {
  return { ckModelsRootText: 'CK Models', loadMoreText: 'x', loadingText: 'y', loadErrorText: 'z' };
}

describe('runtime browser tree texts', () => {
  it('writes the texts of the messages and reports whether one changed', () => {
    const t = target();
    expect(applyRuntimeBrowserTreeTexts(t, { ...DEFAULT_RUNTIME_BROWSER_MESSAGES, ckModelsRoot: 'CK-Modelle' })).toBe(true);
    expect(t.ckModelsRootText).toBe('CK-Modelle');
    expect(t.loadingText).toBe('Loading…');
    expect(applyRuntimeBrowserTreeTexts(t, { ...DEFAULT_RUNTIME_BROWSER_MESSAGES, ckModelsRoot: 'CK-Modelle' })).toBe(false);
  });

  it('follows a language switch: new texts in the data source and one tree refresh per switch', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const t = target();
    const refresh = vi.fn();
    TestBed.runInInjectionContext(() => {
      const resolve = injectRuntimeBrowserMessages();
      bindRuntimeBrowserTreeTexts(t, () => resolve(), refresh);
    });

    TestBed.tick();
    // First run: texts only, the tree has not fetched anything yet.
    expect(t.ckModelsRootText).toBe('CK Models');
    expect(refresh).not.toHaveBeenCalled();

    language.set('de');
    TestBed.tick();
    expect(t.ckModelsRootText).toBe('CK-Modelle');
    expect(t.loadingText).toBe('Wird geladen…');
    expect(refresh).toHaveBeenCalledTimes(1);

    language.set('en');
    TestBed.tick();
    expect(t.ckModelsRootText).toBe('CK Models');
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
