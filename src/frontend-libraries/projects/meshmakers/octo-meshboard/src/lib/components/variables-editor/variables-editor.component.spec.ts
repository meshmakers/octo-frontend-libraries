import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { expectIconButtonsAccessible } from '@meshmakers/shared-ui/testing';
import { VariablesEditorComponent } from './variables-editor.component';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { MeshBoardVariable } from '../../models/meshboard.models';

/** Row remove buttons of the variables editor are named per variable (AB#5580). */
describe('VariablesEditorComponent — actions (AB#5580)', () => {
  it('names every icon-only action (AB#5581 guard)', async () => {
    TestBed.configureTestingModule({
      imports: [VariablesEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MeshBoardVariableService, useValue: { isValidVariableName: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(VariablesEditorComponent);
    fixture.componentInstance.variables = [
      { name: 'plant', type: 'string', source: 'static', value: 'A' } as unknown as MeshBoardVariable,
    ];
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const remove = el.querySelector('button[title="Remove variable"]');
    expect(remove?.getAttribute('aria-label')).toBe('Remove variable plant');
    expectIconButtonsAccessible(fixture);
  });
});

/** Header, row texts and type names of the variables editor follow the host language (AB#6082). */
describe('VariablesEditorComponent — language', () => {
  it('shows German texts and switches back without losing the rows', async () => {
    const language = signal('de');
    TestBed.configureTestingModule({
      imports: [VariablesEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MeshBoardVariableService, useValue: { isValidVariableName: (name: string) => name !== 'bad name' } },
      ],
    });
    const fixture = TestBed.createComponent(VariablesEditorComponent);
    fixture.componentInstance.variables = [
      { name: 'plant', type: 'number', source: 'static', value: '1' } as unknown as MeshBoardVariable,
      { name: 'bad name', type: 'string', source: 'static', value: 'A' } as unknown as MeshBoardVariable,
    ];
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = (): string => el.textContent?.replace(/\s+/g, ' ') ?? '';

    expect(text()).toContain('Variablen');
    expect(text()).toContain('Variable hinzufügen');
    expect(text()).toContain('Konfiguration');
    expect(text()).toContain('Ungültiger Name');
    expect(text()).toContain('Zahl');
    expect(el.querySelector('button[title="Variable entfernen"]')?.getAttribute('aria-label')).toBe('Variable plant entfernen');

    language.set('en');
    fixture.detectChanges();
    expect(text()).toContain('Add Variable');
    expect(text()).toContain('Invalid name');
    expect(text()).toContain('Number');
    expect(fixture.componentInstance.variables.map(v => v.name)).toEqual(['plant', 'bad name']);
  });

  it('names type, value and default in the header and at each field, in the host language', async () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      imports: [VariablesEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MeshBoardVariableService, useValue: { isValidVariableName: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(VariablesEditorComponent);
    // Filled fields: the placeholders are gone, only the labels name them.
    fixture.componentInstance.variables = (['string', 'number', 'boolean', 'date', 'datetime'] as const).map(type => ({
      name: `v_${type}`, type, source: 'static', value: '2026-12-16', defaultValue: '2026-12-16',
    }));
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const texts = (selector: string): string[] =>
      Array.from(el.querySelectorAll(selector)).map(e => e.textContent?.trim() ?? '');
    const header = '.list-header :is(.header-type, .header-value, .header-default)';

    expect(texts(header)).toEqual(['Type', 'Value', 'Default']);
    expect(texts('.value-field > .field-label')).toEqual(Array(5).fill('Value'));
    expect(texts('.default-field > .field-label')).toEqual(Array(5).fill('Default'));
    expect(el.querySelectorAll('.value-field > .value-input')).toHaveLength(5);
    expect(el.querySelectorAll('.default-field > .default-input')).toHaveLength(5);

    language.set('de');
    fixture.detectChanges();
    expect(texts(header)).toEqual(['Typ', 'Wert', 'Standard']);
    expect(texts('.value-field > .field-label')).toEqual(Array(5).fill('Wert'));
  });

  it('renders the usage hint as one sentence with the syntax as code, in German word order and in English unchanged', async () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      imports: [VariablesEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MeshBoardVariableService, useValue: { isValidVariableName: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(VariablesEditorComponent);
    fixture.componentInstance.variables = [];
    fixture.detectChanges();
    await fixture.whenStable();
    const hint = (): HTMLElement => (fixture.nativeElement as HTMLElement).querySelector('.usage-hint') as HTMLElement;
    const text = (): string => hint().textContent?.replace(/\s+/g, ' ').trim() ?? '';

    expect(text()).toBe('Usage: Reference variables in filter values as ${variableName}');
    expect(hint().querySelector('code')?.textContent).toBe('${variableName}');

    language.set('de');
    fixture.detectChanges();
    expect(text()).toBe('Verwendung: Verweisen Sie in Filterwerten mit ${variableName} auf Variablen.');
    expect(hint().querySelector('code')?.textContent).toBe('${variableName}');
  });
});
