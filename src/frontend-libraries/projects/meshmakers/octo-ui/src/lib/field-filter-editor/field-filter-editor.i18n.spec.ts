import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import { AttributeSelectorService, FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import DE from '../../../i18n/de.json';
import { FieldFilterEditorComponent, FieldFilterItem } from './field-filter-editor.component';

describe('FieldFilterEditorComponent value placeholder texts (AB#6082)', () => {
  const filter = (operator: FieldFilterOperatorsDto): FieldFilterItem => ({ id: 1, attributePath: 'name', operator, comparisonValue: '' });

  it('follows the host language for the plain and the list placeholder', async () => {
    const language = signal('en');
    await TestBed.configureTestingModule({
      imports: [FieldFilterEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: AttributeSelectorService, useValue: { getAvailableAttributes: vi.fn() } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    }).compileComponents();
    const component = TestBed.createComponent(FieldFilterEditorComponent).componentInstance;

    expect(component.getValuePlaceholder(filter(FieldFilterOperatorsDto.EqualsDto))).toBe('Enter value');
    expect(component.getValuePlaceholder(filter(FieldFilterOperatorsDto.InDto))).toBe('Values: A,B,C or "value,with,comma"');

    language.set('de');
    expect(component.getValuePlaceholder(filter(FieldFilterOperatorsDto.EqualsDto))).toBe('Wert eingeben');
    expect(component.getValuePlaceholder(filter(FieldFilterOperatorsDto.InDto))).toBe('Werte: A,B,C oder "Wert,mit,Komma"');
  });
});
