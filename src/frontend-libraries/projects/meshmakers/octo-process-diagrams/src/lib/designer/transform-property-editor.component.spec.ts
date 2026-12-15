import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { TransformPropertyEditorComponent } from './transform-property-editor.component';
import { PropertyBinding, TransformProperty } from '../primitives/models/transform-property.models';

/** The transform property editor texts follow the host language without a reload (AB#6082). */
describe('TransformPropertyEditorComponent — language', () => {
  function setup() {
    const language = signal('en');
    TestBed.configureTestingModule({
      imports: [TransformPropertyEditorComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const fixture = TestBed.createComponent(TransformPropertyEditorComponent);
    return { language, fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('switches the empty state and toolbar texts from English to German', () => {
    const { language, fixture, host } = setup();
    fixture.detectChanges();

    expect(host.querySelector('.editor-toolbar button')?.textContent?.trim()).toBe('Add Property');
    expect(host.querySelector('.empty-state p')?.textContent?.trim()).toBe('No transform properties defined.');

    language.set('de');
    fixture.detectChanges();

    expect(host.querySelector('.editor-toolbar button')?.textContent?.trim()).toBe('Eigenschaft hinzufügen');
    expect(host.querySelector('.empty-state p')?.textContent?.trim()).toBe('Keine Transformationseigenschaften definiert.');
  });

  it('switches property details, counted bindings and aria labels', () => {
    const { language, fixture, host } = setup();
    const property: TransformProperty = { id: 'speed', name: 'Speed', type: 'number', defaultValue: 5, min: 0, max: 10 };
    const binding: PropertyBinding = { propertyId: 'speed', targetType: 'primitive', targetId: 'p1', effectType: 'visible', expression: 'value' };
    fixture.componentInstance.transformProperties = [property];
    fixture.componentInstance.propertyBindings = [binding];
    fixture.detectChanges();

    const details = () => Array.from(host.querySelectorAll('.property-details .detail')).map(e => e.textContent?.trim());
    const deleteButton = () => host.querySelector('.property-actions button[themeColor="error"]') as HTMLElement;
    expect(details()).toEqual(['Default: 5', 'Range: 0 - 10', '1 binding']);
    expect(deleteButton().getAttribute('aria-label')).toBe('Delete property Speed');
    const badge = () => host.querySelector('.property-type-badge')?.textContent?.trim();
    expect(badge()).toBe('Number');

    fixture.componentInstance.propertyBindings = [binding, { ...binding, targetId: 'p2' }];
    fixture.detectChanges();
    expect(details()[2]).toBe('2 bindings');

    language.set('de');
    fixture.detectChanges();

    expect(details()).toEqual(['Standardwert: 5', 'Bereich: 0 - 10', '2 Bindungen']);
    expect(deleteButton().getAttribute('aria-label')).toBe('Eigenschaft Speed löschen');
    expect(badge()).toBe('Zahl');
  });

  it('seeds the name of a new property in the current language', () => {
    const { language, fixture } = setup();
    language.set('de');
    fixture.componentInstance.addProperty();
    expect(fixture.componentInstance.editFormData().name).toBe('Neue Eigenschaft');
  });
});
