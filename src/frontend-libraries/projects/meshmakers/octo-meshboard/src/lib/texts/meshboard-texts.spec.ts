import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { DEFAULT_MESHBOARD_MESSAGES, MESHBOARD_MESSAGES, MESHBOARD_MESSAGES_I18N_AREA, injectMeshBoardMessages } from '../utils/meshboard-messages';
import { injectMeshBoardTexts, meshBoardCountText, meshBoardTextKey } from './meshboard-texts';

/**
 * Every text area of octo-meshboard with its English defaults. A new area is added here, so the spec
 * checks that `i18n/en.json` mirrors its defaults and `i18n/de.json` translates every key.
 */
const AREAS: [string, object][] = [
  [MESHBOARD_MESSAGES_I18N_AREA, DEFAULT_MESHBOARD_MESSAGES],
];

function lookupArea(table: object, area: string): Record<string, unknown> {
  const root = (table as { MM: { OCTO_MESHBOARD: Record<string, Record<string, unknown>> } }).MM.OCTO_MESHBOARD;
  return root[area] ?? {};
}

describe('octo-meshboard texts (AB#6166)', () => {
  it('en.json mirrors every default of every area, de.json translates every key', () => {
    for (const [area, defaults] of AREAS) {
      expect(Object.keys(lookupArea(EN, area)).sort(), area).toEqual(Object.keys(defaults).sort());
      for (const [member, text] of Object.entries(defaults)) {
        const key = meshBoardTextKey(area, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
    }
  });

  it('every area of en.json is registered here', () => {
    const registered = AREAS.map(([area]) => area).sort();
    expect(Object.keys((EN as { MM: { OCTO_MESHBOARD: object } }).MM.OCTO_MESHBOARD).sort()).toEqual(registered);
  });

  it('without a host translation the English defaults are unchanged', () => {
    TestBed.configureTestingModule({});
    const texts = TestBed.runInInjectionContext(() => injectMeshBoardTexts(MESHBOARD_MESSAGES_I18N_AREA, DEFAULT_MESHBOARD_MESSAGES));
    expect(texts()).toEqual(DEFAULT_MESHBOARD_MESSAGES);
    const messages = TestBed.runInInjectionContext(() => injectMeshBoardMessages());
    expect(messages().loadingMeshBoard).toBe('Loading MeshBoard...');
  });

  it('host messages > host translation > default, and a language switch is picked up', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        // Another host (e.g. an app with its own MESHBOARD_MESSAGES) keeps its override.
        { provide: MESHBOARD_MESSAGES, useValue: { refreshAllWidgets: 'Reload board' } },
      ],
    });
    const messages = TestBed.runInInjectionContext(() => injectMeshBoardMessages());

    expect(messages().loadingMeshBoard).toBe('Loading MeshBoard...');
    expect(messages().refreshAllWidgets).toBe('Reload board');
    language.set('de');
    expect(messages().loadingMeshBoard).toBe('MeshBoard wird geladen...');
    expect(messages().noDataAvailable).toBe('Keine Daten verfügbar');
    expect(messages().refreshAllWidgets).toBe('Reload board');
  });

  it('counted texts pick One / Other and fill {count}', () => {
    const texts = { itemsOne: '{count} item in {name}', itemsOther: '{count} items in {name}' };
    expect(meshBoardCountText(texts, 'items', 1, { name: 'A' })).toBe('1 item in A');
    expect(meshBoardCountText(texts, 'items', 3, { name: 'A' })).toBe('3 items in A');
  });
});
