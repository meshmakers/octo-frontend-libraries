import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import {
  DEFAULT_RUNTIME_BROWSER_MESSAGES,
  RuntimeBrowserTextMember,
  injectRuntimeBrowserMessages,
  runtimeBrowserMessageKey,
} from './runtime-browser.model';

describe('runtime browser i18n', () => {
  it('en.json mirrors every text default, de.json translates every key', () => {
    const textMembers = Object.entries(DEFAULT_RUNTIME_BROWSER_MESSAGES).filter(([, v]) => typeof v === 'string');
    expect(textMembers.length).toBeGreaterThan(100);
    for (const [member, text] of textMembers) {
      const key = runtimeBrowserMessageKey(member as RuntimeBrowserTextMember);
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
    }
  });

  it('without a host translation the English defaults are unchanged', () => {
    TestBed.configureTestingModule({});
    const resolve = TestBed.runInInjectionContext(() => injectRuntimeBrowserMessages());
    expect(resolve()).toEqual(DEFAULT_RUNTIME_BROWSER_MESSAGES);
    expect(resolve({ title: 'Host title' }).title).toBe('Host title');
  });

  it('host override > host translation > default, and a language switch is picked up', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const resolve = TestBed.runInInjectionContext(() => injectRuntimeBrowserMessages());
    expect(resolve().attributes).toBe('Attributes');
    language.set('de');
    expect(resolve().attributes).toBe('Attribute');
    expect(resolve().associations).toBe('Assoziationen');
    // RUNTIME_BROWSER_MESSAGES / messages input still win.
    expect(resolve({ associations: 'Beziehungen' }).associations).toBe('Beziehungen');
    // Nested message objects (property grid, list view) pass through untouched.
    expect(resolve({ propertyGrid: { searchPlaceholder: 'x' } }).propertyGrid).toEqual({ searchPlaceholder: 'x' });
  });
});
