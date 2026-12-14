import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, MmTranslationTable, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../i18n/en.json';
import DE from '../../i18n/de.json';
import {
  DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES,
  TREE_NAVIGATION_ROLE_HINT_EXAMPLE,
  TreeNavigationSettingsMessages,
  injectTreeNavigationSettingsMessages,
  treeNavigationSettingsMessageKey,
} from './tree-navigation-settings.messages';

/** A host translation store as ngx-translate would answer it: `undefined` for unknown keys. */
function host(table: MmTranslationTable, language: () => string) {
  return (key: string): string | undefined => (language() === 'de' ? lookupMmTable(table, key) : undefined);
}

describe('tree navigation settings texts', () => {
  it('en.json mirrors the English defaults key by key, de.json has every key', () => {
    expect(DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES.roleHint).toBe('e.g. {example}');
    for (const [member, text] of Object.entries(DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES)) {
      const key = treeNavigationSettingsMessageKey(member as keyof TreeNavigationSettingsMessages);
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeDefined();
    }
    const enArea = (EN as unknown as { MM: { OCTO_UI: { TREE_NAVIGATION_SETTINGS: object } } }).MM.OCTO_UI.TREE_NAVIGATION_SETTINGS;
    expect(Object.keys(enArea).sort()).toEqual(Object.keys(DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES).sort());
  });

  it('a consumer without MM_TRANSLATE sees the English defaults', () => {
    TestBed.configureTestingModule({});
    const texts = TestBed.runInInjectionContext(() => injectTreeNavigationSettingsMessages(() => undefined));
    // English output unchanged: the example role id is filled into the hint
    expect(texts()).toEqual({ ...DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES, roleHint: `e.g. ${TREE_NAVIGATION_ROLE_HINT_EXAMPLE}` });
  });

  it('follows a language switch (DE, then EN) and the messages input still wins', () => {
    const language = signal('de');
    const overrides = signal<Partial<TreeNavigationSettingsMessages> | undefined>({ save: 'Sichern' });
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: host(DE, language) },
      ],
    });
    const texts = TestBed.runInInjectionContext(() => injectTreeNavigationSettingsMessages(() => overrides()));
    expect(texts().title).toBe('Baumnavigation');
    expect(texts().save).toBe('Sichern');
    expect(texts().roleHint).toBe(`z. B. ${TREE_NAVIGATION_ROLE_HINT_EXAMPLE}`);

    language.set('en');
    expect(texts().title).toBe('Tree navigation');
    expect(texts().save).toBe('Sichern');
    overrides.set(undefined);
    expect(texts().save).toBe('Save');
  });
});
