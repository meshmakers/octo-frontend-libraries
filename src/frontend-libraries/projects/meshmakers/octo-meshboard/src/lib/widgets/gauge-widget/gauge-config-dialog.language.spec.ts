import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { AttributeSelectorService, CkModelService, CkTypeSelectorService } from '@meshmakers/octo-services';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { GaugeConfigDialogComponent } from './gauge-config-dialog.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { QueryExecutorService } from '../../services/query-executor.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';

/** The gauge configuration dialog follows the host language, modelled on the KPI spec (AB#6082). */
describe('GaugeConfigDialogComponent — language', () => {
  const language = signal('en');
  const FORMULA_EXAMPLE = 'max(0, min(100, (1 - ${import} / ${consumption}) * 100))';

  interface Protected {
    formulaPlaceholder(): string;
    removeRangeLabel(index: number): string;
  }

  async function open(): Promise<GaugeConfigDialogComponent> {
    TestBed.configureTestingModule({
      imports: [GaugeConfigDialogComponent],
      providers: [
        MeshBoardStateService,
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MeshBoardPersistenceService, useValue: {} },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: CkModelService, useValue: {} },
        { provide: CkTypeSelectorService, useValue: {} },
        { provide: AttributeSelectorService, useValue: {} },
        { provide: QueryExecutorService, useValue: {} },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: {} },
        { provide: GetRuntimeQueryColumnsDtoGQL, useValue: {} },
        { provide: WindowRef, useValue: { close: vi.fn() } }
      ]
    });
    TestBed.overrideComponent(GaugeConfigDialogComponent, { set: { template: '', imports: [] } });
    TestBed.inject(MeshBoardStateService).setConfig({
      id: 'board', name: 'Board', columns: 6, rowHeight: 200, gap: 16, widgets: [], variables: []
    });
    const component = TestBed.createComponent(GaugeConfigDialogComponent).componentInstance;
    Object.assign(component, { initialWidgetId: 'self', initialDataSourceType: 'static' });
    await component.ngOnInit();
    return component;
  }

  const internals = (c: GaugeConfigDialogComponent): Protected => c as unknown as Protected;

  beforeEach(() => language.set('en'));

  it('gives the entity search dialog column headers that follow the language', async () => {
    const component = await open();
    vi.spyOn(component as unknown as { loadAvailableAttributes: () => void }, 'loadAvailableAttributes').mockImplementation(() => undefined);
    component.onCkTypeSelected({ rtCkTypeId: 'Test/Machine', fullName: 'Test/Machine-1' } as never);
    const headers = (): string[] => component.entityDialogDataSource!.getColumns().map(c => (typeof c === 'string' ? c : c.displayName ?? ''));

    expect(headers()).toEqual(['Name', 'Description', 'RT-ID', 'CK Type']);
    language.set('de');
    expect(headers()).toEqual(['Name', 'Beschreibung', 'RT-ID', 'CK-Typ']);
    language.set('en');
    expect(headers()).toEqual(['Name', 'Description', 'RT-ID', 'CK Type']);
  });

  it('names the remove button of a range with its number in English and German', async () => {
    const component = await open();

    expect(internals(component).removeRangeLabel(0)).toBe('Remove range 1');
    language.set('de');
    expect(internals(component).removeRangeLabel(0)).toBe('Bereich 1 entfernen');
  });

  it('keeps the formula example in the placeholder in both languages', async () => {
    const component = await open();

    expect(internals(component).formulaPlaceholder()).toBe(`e.g., ${FORMULA_EXAMPLE}`);
    language.set('de');
    expect(internals(component).formulaPlaceholder()).toBe(`z. B. ${FORMULA_EXAMPLE}`);
    expect(internals(component).formulaPlaceholder()).toContain(FORMULA_EXAMPLE);
  });

  it('passes entity search texts in the current language to the search input and its dialog', async () => {
    const component = await open();

    expect(component.entitySelectTexts.input().advancedSearchLabel).toBe('Advanced Search...');
    expect(component.entitySelectTexts.dialog().searchPlaceholder).toBe('Search...');
    language.set('de');
    expect(component.entitySelectTexts.input().advancedSearchLabel).toBe('Erweiterte Suche...');
    expect(component.entitySelectTexts.dialog()).toMatchObject({ searchPlaceholder: 'Suchen...', cancelButton: 'Abbrechen', pagerPage: 'Seite' });
  });
});
