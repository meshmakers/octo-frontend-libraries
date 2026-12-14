import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { ATTRIBUTE_SELECTOR_I18N_AREA, DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES } from '../attribute-selector-dialog/attribute-selector-dialog.messages';
import { CK_TYPE_SELECTOR_DIALOG_I18N_AREA, DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES } from '../ck-type-selector-dialog/ck-type-selector-dialog.messages';
import { CK_TYPE_SELECTOR_INPUT_I18N_AREA, DEFAULT_CK_TYPE_SELECTOR_INPUT_MESSAGES } from '../ck-type-selector-input/ck-type-selector-input.messages';
import { DEFAULT_ENTITY_SELECTOR_MESSAGES, ENTITY_SELECTOR_I18N_AREA } from '../entity-selector-dialog/entity-selector-dialog.messages';
import { DEFAULT_FIELD_FILTER_EDITOR_MESSAGES, FIELD_FILTER_EDITOR_I18N_AREA } from '../field-filter-editor/field-filter-editor.messages';
import { DEFAULT_PROPERTY_GRID_MESSAGES, PROPERTY_GRID_I18N_AREA } from '../property-grid/property-grid.messages';
import { DATA_MAPPING_OVERVIEW_I18N_AREA, DEFAULT_DATA_MAPPING_OVERVIEW_MESSAGES } from '../runtime-browser/components/data-mapping-overview/data-mapping-overview.messages';
import { DEFAULT_MAPPING_COVERAGE_TREE_MESSAGES, MAPPING_COVERAGE_TREE_I18N_AREA } from '../runtime-browser/components/mapping-coverage-tree/mapping-coverage-tree.messages';
import { DEFAULT_MAPPING_DIALOGS_MESSAGES, MAPPING_DIALOGS_I18N_AREA } from '../runtime-browser/components/mapping-coverage-tree/mapping-dialogs.messages';
import { formatOctoUiText, injectOctoUiTexts, octoUiTextKey, octoUiTextSegments } from './octo-ui-texts';

const AREAS: [string, object][] = [
  [ATTRIBUTE_SELECTOR_I18N_AREA, DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES],
  [CK_TYPE_SELECTOR_DIALOG_I18N_AREA, DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES],
  [CK_TYPE_SELECTOR_INPUT_I18N_AREA, DEFAULT_CK_TYPE_SELECTOR_INPUT_MESSAGES],
  [ENTITY_SELECTOR_I18N_AREA, DEFAULT_ENTITY_SELECTOR_MESSAGES],
  [FIELD_FILTER_EDITOR_I18N_AREA, DEFAULT_FIELD_FILTER_EDITOR_MESSAGES],
  [PROPERTY_GRID_I18N_AREA, DEFAULT_PROPERTY_GRID_MESSAGES],
  [DATA_MAPPING_OVERVIEW_I18N_AREA, DEFAULT_DATA_MAPPING_OVERVIEW_MESSAGES],
  [MAPPING_COVERAGE_TREE_I18N_AREA, DEFAULT_MAPPING_COVERAGE_TREE_MESSAGES],
  [MAPPING_DIALOGS_I18N_AREA, DEFAULT_MAPPING_DIALOGS_MESSAGES],
];

describe('octo-ui component texts', () => {
  it('en.json mirrors every default of every area, de.json translates every key', () => {
    for (const [area, defaults] of AREAS) {
      const enArea = lookupArea(EN, area);
      expect(Object.keys(enArea).sort(), area).toEqual(Object.keys(defaults).sort());
      for (const [member, text] of Object.entries(defaults)) {
        const key = octoUiTextKey(area, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
    }
  });

  it('without a host translation the English defaults are unchanged', () => {
    TestBed.configureTestingModule({});
    const texts = TestBed.runInInjectionContext(() =>
      injectOctoUiTexts(PROPERTY_GRID_I18N_AREA, DEFAULT_PROPERTY_GRID_MESSAGES));
    expect(texts()).toEqual(DEFAULT_PROPERTY_GRID_MESSAGES);
  });

  it('override > host translation > default, and a language switch is picked up', () => {
    const language = signal('en');
    // The host answers in German only and overrides one octo-ui key with its own text.
    const hostOverride: Record<string, string> = { [octoUiTextKey(FIELD_FILTER_EDITOR_I18N_AREA, 'addFilter')]: 'Neuer Filter' };
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        {
          provide: MM_TRANSLATE,
          useValue: (key: string) => (language() === 'de' ? hostOverride[key] ?? lookupMmTable(DE, key) : undefined),
        },
      ],
    });
    const overrides = signal<{ columnValue?: string } | undefined>(undefined);
    const texts = TestBed.runInInjectionContext(() =>
      injectOctoUiTexts(FIELD_FILTER_EDITOR_I18N_AREA, DEFAULT_FIELD_FILTER_EDITOR_MESSAGES, () => overrides()));

    expect(texts().operatorEquals).toBe('Equals');
    language.set('de');
    expect(texts().operatorEquals).toBe('Gleich');
    expect(texts().addFilter).toBe('Neuer Filter');
    overrides.set({ columnValue: 'Vergleichswert' });
    expect(texts().columnValue).toBe('Vergleichswert');
    language.set('en');
    expect(texts().addFilter).toBe('Add Filter');
    expect(texts().columnValue).toBe('Vergleichswert');
  });

  it('formats {name} placeholders and keeps unknown ones', () => {
    expect(formatOctoUiText('{visible} of {total}', { visible: 2, total: 5 })).toBe('2 of 5');
    expect(formatOctoUiText('{count} records {x}', { count: 3 })).toBe('3 records {x}');
  });

  it('splits a text at its placeholders into plain and code segments', () => {
    expect(octoUiTextSegments('Optional. {value} = raw source value.', { value: 'value' })).toEqual([
      { text: 'Optional. ', code: false },
      { text: 'value', code: true },
      { text: ' = raw source value.', code: false },
    ]);
    expect(octoUiTextSegments('{a}/{b} {x}', { a: 'States', b: 'DataPoints' })).toEqual([
      { text: 'States', code: true },
      { text: '/', code: false },
      { text: 'DataPoints', code: true },
      { text: ' {x}', code: false },
    ]);
  });
});

function lookupArea(table: object, area: string): Record<string, string> {
  const ui = (table as { MM: { OCTO_UI: Record<string, Record<string, string>> } }).MM.OCTO_UI;
  return ui[area] ?? {};
}
