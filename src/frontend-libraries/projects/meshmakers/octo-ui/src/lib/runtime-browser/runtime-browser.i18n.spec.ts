import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import {
  DEFAULT_RUNTIME_BROWSER_MESSAGES,
  RUNTIME_BROWSER_TEXT_GROUPS,
  RuntimeBrowserTextMember,
  injectRuntimeBrowserMessages,
  runtimeBrowserGroupMessageKey,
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
  it('en.json mirrors every member of the nested text groups, de.json translates them', () => {
    for (const group of RUNTIME_BROWSER_TEXT_GROUPS) {
      const members = Object.entries(DEFAULT_RUNTIME_BROWSER_MESSAGES[group] ?? {});
      expect(members.length, group).toBeGreaterThan(0);
      for (const [member, text] of members) {
        const key = runtimeBrowserGroupMessageKey(group, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
        expect(lookupMmTable(DE, key), key).not.toBe(text);
      }
    }
  });

  it('nested text groups (validation, drop zone, previews) follow the language and merge host overrides per member', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const resolve = TestBed.runInInjectionContext(() => injectRuntimeBrowserMessages());
    expect(resolve().attributeField?.errorMessage).toBe('This field is required or invalid.');
    language.set('de');
    expect(resolve().attributeField?.errorMessage).toBe('Dieses Feld ist erforderlich oder ungültig.');
    expect(resolve().dragDrop?.dropZone).toBe('Dateien zum Hochladen hier ablegen');
    expect(resolve().binaryReference?.label).toBe('Vorschau (aus gespeicherten Daten wiederhergestellt)');
    expect(resolve().referencePreview?.label).toBe('Vorschau (Referenzdatei)');
    // A host override of one member wins; the other members of the group stay translated.
    const merged = resolve({ dragDrop: { dropZone: 'Host drop zone' } }).dragDrop;
    expect(merged?.dropZone).toBe('Host drop zone');
    expect(merged?.errorFileTooBig).toBe('Die Datei ist zu groß.');
  });
});
