import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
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
