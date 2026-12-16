import { LOCALE_ID, Provider, signal } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import { SymbolDefinition, SymbolInstance } from '../primitives/models/symbol.model';
import DE from '../../../i18n/de.json';
import { PropertyInspectorComponent } from './property-inspector.component';
import { ProcessElement } from '../process-widget.models';
import { createRectangle } from '../primitives';
import { DEFAULT_DESIGNER_CREATION_MESSAGES, primitiveTypeLabel, processElementTypeLabel } from './services/designer-creation.service';
import { DEFAULT_TRANSFORM_PROPERTY_EDITOR_MESSAGES, transformPropertyTypeLabel } from './transform-property-editor.component';

/** The property inspector texts follow the host language without a reload (AB#6082). */
describe('PropertyInspectorComponent — language', () => {
  function setup(initial: string) {
    const language = signal(initial);
    TestBed.configureTestingModule({
      imports: [PropertyInspectorComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const fixture = TestBed.createComponent(PropertyInspectorComponent);
    fixture.detectChanges();
    return { fixture, language, text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
  }

  it('switches the empty-selection texts from English to German', () => {
    const { fixture, language, text } = setup('en');
    expect(text()).toContain('No element selected');
    expect(text()).toContain('Click on an element or connection to edit its properties');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Kein Element ausgewählt');
    expect(text()).not.toContain('No element selected');
  });

  it('renders the counted multi-selection text in the host language', () => {
    const { fixture, language, text } = setup('en');
    fixture.componentInstance.selectedElements = [{ id: 'a' }, { id: 'b' }] as unknown as ProcessElement[];
    fixture.detectChanges();
    expect(text()).toContain('2 elements selected');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('2 Elemente ausgewählt');
    expect(text()).toContain('Wählen Sie ein einzelnes Element aus, um Eigenschaften zu bearbeiten.');
  });

  it('shows the type badge of a primitive as a label in the host language', () => {
    const { fixture, language } = setup('en');
    const badge = () => (fixture.nativeElement as HTMLElement).querySelector('.type-badge')?.textContent?.trim();
    fixture.componentInstance.selectedPrimitives = [createRectangle('r1', 10, 10, 100, 50)];
    fixture.detectChanges();
    expect(badge()).toBe('Rectangle');

    language.set('de');
    fixture.detectChanges();
    expect(badge()).toBe('Rechteck');
  });

  it('keeps an unknown element type as it is', () => {
    const { fixture } = setup('de');
    fixture.componentInstance.selectedElements = [{ id: 'e1', type: 'futureType', name: 'X', position: { x: 0, y: 0 }, size: { width: 10, height: 10 } }] as unknown as ProcessElement[];
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.type-badge')?.textContent?.trim()).toBe('futureType');
  });
});

describe('type label helpers', () => {
  const de = (area: string) => (DE as Record<string, Record<string, Record<string, Record<string, string>>>>)['MM']['OCTO_PROCESS_DIAGRAMS'][area];

  it('label primitive, element and property types in German', () => {
    const creation = de('DESIGNER_CREATION') as unknown as typeof DEFAULT_DESIGNER_CREATION_MESSAGES;
    expect(primitiveTypeLabel(creation, 'polyline')).toBe('Polylinie');
    expect(primitiveTypeLabel(creation, 'group')).toBe('Gruppe');
    expect(processElementTypeLabel(creation, 'digitalDisplay')).toBe('Digitalanzeige');
    expect(processElementTypeLabel(creation, 'customSvg')).toBe('SVG');
    const editor = de('TRANSFORM_PROPERTY_EDITOR') as unknown as typeof DEFAULT_TRANSFORM_PROPERTY_EDITOR_MESSAGES;
    expect(transformPropertyTypeLabel(editor, 'number')).toBe('Zahl');
    expect(transformPropertyTypeLabel(editor, 'string')).toBe('Zeichenkette');
    expect(transformPropertyTypeLabel(editor, 'other')).toBe('other');
  });

  it('label them in English by default', () => {
    expect(primitiveTypeLabel(DEFAULT_DESIGNER_CREATION_MESSAGES, 'rectangle')).toBe('Rectangle');
    expect(transformPropertyTypeLabel(DEFAULT_TRANSFORM_PROPERTY_EDITOR_MESSAGES, 'boolean')).toBe('Boolean');
  });
});

/** The symbol size follows the host's MM_FORMAT_LOCALE, else LOCALE_ID (AB#11195). */
describe('PropertyInspectorComponent — format locale', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const definition = { rtId: 'sym-1', name: 'Tank', version: '1.0.0', primitives: [], bounds: { width: 12345, height: 678 } } as SymbolDefinition;
  const instance = { id: 'i1', type: 'symbol', libraryRtId: 'lib-1', symbolRtId: 'sym-1', position: { x: 0, y: 0 } } as SymbolInstance;

  function render(providers: Provider[]) {
    TestBed.configureTestingModule({ imports: [PropertyInspectorComponent], providers });
    const fixture = TestBed.createComponent(PropertyInspectorComponent);
    fixture.componentInstance.symbolDefinitions = new Map([['sym-1', definition]]);
    fixture.componentInstance.selectedSymbolInstances = [instance];
    fixture.detectChanges();
    const size = () => {
      const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.property-row'));
      return rows.find(row => row.querySelector('label')?.textContent?.trim() === 'Size')?.querySelector('.info-value')?.textContent?.trim();
    };
    return { fixture, size };
  }

  it('groups the symbol size in de-AT and en-US and follows a switch', () => {
    const formatLocale = signal('de-AT');
    const { fixture, size } = render([{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }]);
    expect(size()).toBe('12 345 × 678');

    formatLocale.set('en-US');
    fixture.detectChanges();
    expect(size()).toBe('12,345 × 678');
  });

  it('formats the symbol size in LOCALE_ID without MM_FORMAT_LOCALE', () => {
    const { size } = render([{ provide: LOCALE_ID, useValue: 'de-AT' }]);
    expect(size()).toBe('12 345 × 678');
  });
});
