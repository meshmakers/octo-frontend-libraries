import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { PropertyInspectorComponent } from './property-inspector.component';
import { ProcessElement } from '../process-widget.models';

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
});
