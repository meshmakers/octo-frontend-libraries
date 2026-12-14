import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CkModelService } from '@meshmakers/octo-services';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { KpiWidgetComponent } from './kpi-widget.component';
import { DashboardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { QueryExecutorService } from '../../services/query-executor.service';
import { KpiWidgetConfig } from '../../models/meshboard.models';
import { MESHBOARD_LANGUAGE } from '../../utils/meshboard-language';

/** A language switch relabels the KPI widget and reformats its value without querying again. */
describe('KpiWidgetComponent language switch', () => {
  let fixture: ComponentFixture<KpiWidgetComponent>;
  let queryExecutor: { execute: ReturnType<typeof vi.fn> };
  const language = signal('en');

  const config: KpiWidgetConfig = {
    id: 'kpi-1', type: 'kpi', title: 'KPI', col: 1, row: 1, colSpan: 1, rowSpan: 1, valueAttribute: '',
    dataSource: { type: 'persistentQuery', queryRtId: 'q-1' }, queryMode: 'simpleCount'
  };

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  async function render(): Promise<void> {
    TestBed.inject(MeshBoardStateService).setConfig({ id: 'b', name: 'B', columns: 6, rowHeight: 200, gap: 16, widgets: [config] });
    fixture = TestBed.createComponent(KpiWidgetComponent);
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    language.set('en');
    queryExecutor = { execute: vi.fn() };
    TestBed.configureTestingModule({
      imports: [KpiWidgetComponent],
      providers: [
        MeshBoardStateService,
        { provide: MeshBoardPersistenceService, useValue: {} },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn() } },
        { provide: DashboardDataService, useValue: {} },
        { provide: QueryExecutorService, useValue: queryExecutor },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MESHBOARD_LANGUAGE, useValue: language.asReadonly() },
      ]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows the load error in the new language without loading again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    queryExecutor.execute.mockReturnValue(throwError(() => new Error('boom')));
    await render();
    expect(text()).toContain('Failed to load data');
    const calls = queryExecutor.execute.mock.calls.length;

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Daten konnten nicht geladen werden');
    expect(text()).not.toContain('Failed to load data');
    expect(queryExecutor.execute.mock.calls.length).toBe(calls);
  });

  it('reformats the value in the new number format without loading again', async () => {
    queryExecutor.execute.mockReturnValue(of({ totalCount: 12345, rows: [], columns: [] }));
    await render();
    expect(fixture.componentInstance.value()).toBe('12,345');
    const calls = queryExecutor.execute.mock.calls.length;

    language.set('de');
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('12.345');
    expect(queryExecutor.execute.mock.calls.length).toBe(calls);
  });

  it('names a circular variable reference in the new language', () => {
    const a: KpiWidgetConfig = { ...config, id: 'a', dataSource: { type: 'static' }, valueMode: 'formula', formula: '${y}', outputVariableName: 'x' };
    const b: KpiWidgetConfig = { ...config, id: 'b', dataSource: { type: 'static' }, valueMode: 'formula', formula: '${x}', outputVariableName: 'y' };
    TestBed.inject(MeshBoardStateService).setConfig({ id: 'b', name: 'B', columns: 6, rowHeight: 200, gap: 16, widgets: [a, b] });
    fixture = TestBed.createComponent(KpiWidgetComponent);
    fixture.componentRef.setInput('config', a);
    fixture.detectChanges();
    expect(fixture.componentInstance.formulaError()).toBe('Circular variable reference');

    language.set('de');
    fixture.detectChanges();

    expect(fixture.componentInstance.formulaError()).toBe('Zirkulärer Variablenbezug');
  });
});
