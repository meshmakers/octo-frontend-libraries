import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
// AREAS-IMPORTS:begin
import { DEFAULT_SYMBOL_EDITOR_MESSAGES, SYMBOL_EDITOR_I18N_AREA } from '../admin/symbol-editor.component';
import { DEFAULT_SYMBOL_LIBRARY_ADMIN_MESSAGES, SYMBOL_LIBRARY_ADMIN_I18N_AREA } from '../admin/symbol-library-admin.component';
import { ANIMATION_EDITOR_I18N_AREA, DEFAULT_ANIMATION_EDITOR_MESSAGES } from '../designer/animation-editor.component';
import { BINDING_EDITOR_I18N_AREA, DEFAULT_BINDING_EDITOR_MESSAGES } from '../designer/binding-editor-dialog.component';
import { DEFAULT_DOCKVIEW_MESSAGES, DOCKVIEW_I18N_AREA } from '../designer/dockview/dockview.component';
import { DEFAULT_ELEMENT_PALETTE_MESSAGES, ELEMENT_PALETTE_I18N_AREA } from '../designer/element-palette.component';
import { ANIMATIONS_PANEL_I18N_AREA, DEFAULT_ANIMATIONS_PANEL_MESSAGES } from '../designer/panels/animations-panel.component';
import { DEFAULT_SETTINGS_PANEL_MESSAGES, SETTINGS_PANEL_I18N_AREA } from '../designer/panels/settings-panel.component';
import { DEFAULT_SIMULATION_PANEL_MESSAGES, SIMULATION_PANEL_I18N_AREA } from '../designer/panels/simulation-panel.component';
import { DEFAULT_STYLES_PANEL_MESSAGES, STYLES_PANEL_I18N_AREA } from '../designer/panels/styles-panel.component';
import { DEFAULT_PATH_EDITOR_MESSAGES, PATH_EDITOR_I18N_AREA } from '../designer/path-editor.component';
import { DEFAULT_DESIGNER_MESSAGES, DESIGNER_I18N_AREA } from '../designer/process-designer.component';
import { DEFAULT_PROPERTY_INSPECTOR_MESSAGES, PROPERTY_INSPECTOR_I18N_AREA } from '../designer/property-inspector.component';
import { DEFAULT_DESIGNER_CONTEXT_MENU_MESSAGES, DESIGNER_CONTEXT_MENU_I18N_AREA } from '../designer/services/designer-context-menu.service';
import { DEFAULT_DESIGNER_CREATION_MESSAGES, DESIGNER_CREATION_I18N_AREA } from '../designer/services/designer-creation.service';
import { DEFAULT_DESIGNER_KEYBOARD_MESSAGES, DESIGNER_KEYBOARD_I18N_AREA } from '../designer/services/designer-keyboard.service';
import { DEFAULT_DESIGNER_LAYOUT_MESSAGES, DESIGNER_LAYOUT_I18N_AREA } from '../designer/services/designer-layout.service';
import { DEFAULT_SIMULATION_MESSAGES, SIMULATION_I18N_AREA } from '../designer/simulation-panel.component';
import { DEFAULT_SYMBOL_LIBRARY_PANEL_MESSAGES, SYMBOL_LIBRARY_PANEL_I18N_AREA } from '../designer/symbol-library-panel.component';
import { DEFAULT_TRANSFORM_PROPERTY_EDITOR_MESSAGES, TRANSFORM_PROPERTY_EDITOR_I18N_AREA } from '../designer/transform-property-editor.component';
import { DEFAULT_PROCESS_DIAGRAM_LIST_MESSAGES, PROCESS_DIAGRAM_LIST_I18N_AREA } from '../pages/process-diagram-list/process-diagram-list.component';
import { DEFAULT_SYMBOL_EDITOR_PAGE_MESSAGES, SYMBOL_EDITOR_PAGE_I18N_AREA } from '../pages/symbol-editor-page/symbol-editor-page.component';
import { DEFAULT_SYMBOL_LIBRARY_DETAIL_MESSAGES, SYMBOL_LIBRARY_DETAIL_I18N_AREA } from '../pages/symbol-library-detail/symbol-library-detail.component';
import { DEFAULT_SYMBOL_LIBRARY_LIST_MESSAGES, SYMBOL_LIBRARY_LIST_I18N_AREA } from '../pages/symbol-library-list/symbol-library-list.component';
import { ANIMATION_PRESETS_I18N_AREA, DEFAULT_ANIMATION_PRESETS_MESSAGES } from '../primitives/models/animation.models';
// AREAS-IMPORTS:end
import {
  formatProcessDiagramText,
  injectProcessDiagramTexts,
  processDiagramCountText,
  processDiagramTextKey,
  processDiagramTextParts,
} from './process-diagram-texts';

/**
 * Every text area of octo-process-diagrams with its English defaults. A new area is added here, so the spec
 * checks that `i18n/en.json` mirrors its defaults and `i18n/de.json` translates every key.
 */
const AREAS: [string, object][] = [
  // AREAS:begin
  [ANIMATIONS_PANEL_I18N_AREA, DEFAULT_ANIMATIONS_PANEL_MESSAGES],
  [ANIMATION_EDITOR_I18N_AREA, DEFAULT_ANIMATION_EDITOR_MESSAGES],
  [ANIMATION_PRESETS_I18N_AREA, DEFAULT_ANIMATION_PRESETS_MESSAGES],
  [BINDING_EDITOR_I18N_AREA, DEFAULT_BINDING_EDITOR_MESSAGES],
  [DESIGNER_CONTEXT_MENU_I18N_AREA, DEFAULT_DESIGNER_CONTEXT_MENU_MESSAGES],
  [DESIGNER_CREATION_I18N_AREA, DEFAULT_DESIGNER_CREATION_MESSAGES],
  [DESIGNER_I18N_AREA, DEFAULT_DESIGNER_MESSAGES],
  [DESIGNER_KEYBOARD_I18N_AREA, DEFAULT_DESIGNER_KEYBOARD_MESSAGES],
  [DESIGNER_LAYOUT_I18N_AREA, DEFAULT_DESIGNER_LAYOUT_MESSAGES],
  [DOCKVIEW_I18N_AREA, DEFAULT_DOCKVIEW_MESSAGES],
  [ELEMENT_PALETTE_I18N_AREA, DEFAULT_ELEMENT_PALETTE_MESSAGES],
  [PATH_EDITOR_I18N_AREA, DEFAULT_PATH_EDITOR_MESSAGES],
  [PROCESS_DIAGRAM_LIST_I18N_AREA, DEFAULT_PROCESS_DIAGRAM_LIST_MESSAGES],
  [PROPERTY_INSPECTOR_I18N_AREA, DEFAULT_PROPERTY_INSPECTOR_MESSAGES],
  [SETTINGS_PANEL_I18N_AREA, DEFAULT_SETTINGS_PANEL_MESSAGES],
  [SIMULATION_I18N_AREA, DEFAULT_SIMULATION_MESSAGES],
  [SIMULATION_PANEL_I18N_AREA, DEFAULT_SIMULATION_PANEL_MESSAGES],
  [STYLES_PANEL_I18N_AREA, DEFAULT_STYLES_PANEL_MESSAGES],
  [SYMBOL_EDITOR_I18N_AREA, DEFAULT_SYMBOL_EDITOR_MESSAGES],
  [SYMBOL_EDITOR_PAGE_I18N_AREA, DEFAULT_SYMBOL_EDITOR_PAGE_MESSAGES],
  [SYMBOL_LIBRARY_ADMIN_I18N_AREA, DEFAULT_SYMBOL_LIBRARY_ADMIN_MESSAGES],
  [SYMBOL_LIBRARY_DETAIL_I18N_AREA, DEFAULT_SYMBOL_LIBRARY_DETAIL_MESSAGES],
  [SYMBOL_LIBRARY_LIST_I18N_AREA, DEFAULT_SYMBOL_LIBRARY_LIST_MESSAGES],
  [SYMBOL_LIBRARY_PANEL_I18N_AREA, DEFAULT_SYMBOL_LIBRARY_PANEL_MESSAGES],
  [TRANSFORM_PROPERTY_EDITOR_I18N_AREA, DEFAULT_TRANSFORM_PROPERTY_EDITOR_MESSAGES],
  // AREAS:end
];

function lookupArea(table: object, area: string): Record<string, unknown> {
  const root = (table as { MM: { OCTO_PROCESS_DIAGRAMS: Record<string, Record<string, unknown>> } }).MM.OCTO_PROCESS_DIAGRAMS;
  return root[area] ?? {};
}

const SAMPLE = { title: 'Symbols', countOne: '{count} symbol', countOther: '{count} symbols', size: 3 };

describe('octo-process-diagrams texts (AB#6082)', () => {
  it('en.json mirrors every default of every area, de.json translates every key', () => {
    for (const [area, defaults] of AREAS) {
      expect(Object.keys(lookupArea(EN, area)).sort(), area).toEqual(Object.keys(defaults).sort());
      for (const [member, text] of Object.entries(defaults)) {
        const key = processDiagramTextKey(area, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
    }
  });

  it('every area of en.json and de.json is registered here', () => {
    const registered = AREAS.map(([area]) => area).sort();
    expect(Object.keys((EN as { MM: { OCTO_PROCESS_DIAGRAMS: object } }).MM.OCTO_PROCESS_DIAGRAMS).sort()).toEqual(registered);
    expect(Object.keys((DE as { MM: { OCTO_PROCESS_DIAGRAMS: object } }).MM.OCTO_PROCESS_DIAGRAMS).sort()).toEqual(registered);
  });

  it('without a host translation the English defaults are unchanged', () => {
    TestBed.configureTestingModule({});
    const texts = TestBed.runInInjectionContext(() => injectProcessDiagramTexts('SAMPLE', SAMPLE));
    expect(texts()).toEqual(SAMPLE);
  });

  it('overrides > host translation > default, and a language switch is picked up', () => {
    const language = signal('en');
    const german: Record<string, string> = {
      [processDiagramTextKey('SAMPLE', 'title')]: 'Symbole',
      [processDiagramTextKey('SAMPLE', 'countOther')]: '{count} Symbole',
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? german[key] : undefined) },
      ],
    });
    const override = signal<Partial<typeof SAMPLE> | null>(null);
    const texts = TestBed.runInInjectionContext(() => injectProcessDiagramTexts('SAMPLE', SAMPLE, () => override()));

    expect(texts().title).toBe('Symbols');
    language.set('de');
    expect(texts().title).toBe('Symbole');
    expect(texts().countOne).toBe('{count} symbol');
    expect(texts().size).toBe(3);
    override.set({ title: 'Mine' });
    expect(texts().title).toBe('Mine');
    language.set('en');
    override.set(null);
    expect(texts().title).toBe('Symbols');
  });

  it('formats placeholders and picks One / Other for counted texts', () => {
    expect(formatProcessDiagramText('Symbol {name} in {lib}', { name: 'Pump', lib: '{x}' })).toBe('Symbol Pump in {x}');
    expect(formatProcessDiagramText('Keep {unknown}')).toBe('Keep {unknown}');
    expect(processDiagramCountText(SAMPLE, 'count', 1)).toBe('1 symbol');
    expect(processDiagramCountText(SAMPLE, 'count', 4)).toBe('4 symbols');
  });

  it('splits a sentence at its markup slots and keeps the translator\'s word order', () => {
    expect(processDiagramTextParts('Use {code} as input.', ['code'])).toEqual([{ text: 'Use ' }, { text: '', slot: 'code' }, { text: ' as input.' }]);
    expect(processDiagramTextParts('{code} als Eingabe ({n})', ['code'], { n: 2 })).toEqual([{ text: '', slot: 'code' }, { text: ' als Eingabe (2)' }]);
    expect(processDiagramTextParts('No slot {x}', ['code'])).toEqual([{ text: 'No slot {x}' }]);
  });
});
