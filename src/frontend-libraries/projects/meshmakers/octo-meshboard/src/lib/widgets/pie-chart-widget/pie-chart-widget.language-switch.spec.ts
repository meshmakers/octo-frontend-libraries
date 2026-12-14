import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { PieChartWidgetComponent } from './pie-chart-widget.component';
import { QueryExecutorService } from '../../services/query-executor.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { MESHBOARD_LANGUAGE } from '../../utils/meshboard-language';
import { PieChartWidgetConfig } from '../../models/meshboard.models';

/** A language switch relabels the pie chart (texts, names, number format) without querying again. */
describe('PieChartWidgetComponent language switch', () => {
  const language = signal('en');
  let execute: ReturnType<typeof vi.fn>;

  const config: PieChartWidgetConfig = {
    id: 'w1', type: 'pieChart', title: 'States', col: 1, row: 1, colSpan: 2, rowSpan: 2,
    dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'runtime' },
    chartType: 'pie', categoryField: 'state', valueField: 'count',
    categoryLabels: { RUNNING: { en: 'In operation', de: 'In Betrieb' } }
  };

  function setup(columns: { attributePath: string }[]): void {
    execute = vi.fn().mockReturnValue(of({
      family: 'runtime', queryRtId: 'q1', associatedCkTypeId: null, columns,
      rows: [{ __typename: 'RtSimpleQueryRow', cells: [{ attributePath: 'state', value: 'RUNNING' }, { attributePath: 'count', value: 1234.5 }] }],
      totalCount: 1, hasNextPage: false, endCursor: null
    }));
    TestBed.configureTestingModule({
      imports: [PieChartWidgetComponent],
      providers: [
        { provide: QueryExecutorService, useValue: { execute } },
        { provide: MeshBoardDataService, useValue: {} },
        {
          provide: MeshBoardStateService,
          useValue: {
            resolveStreamDataScope: vi.fn().mockReturnValue({ kind: 'unscoped' }),
            resolveStreamDataTimeArgs: vi.fn().mockReturnValue(undefined),
            resolveStreamDataRtIds: vi.fn().mockReturnValue(undefined),
            getVariables: vi.fn().mockReturnValue([])
          }
        },
        { provide: MeshBoardVariableService, useValue: { convertToFieldFilterDto: vi.fn().mockReturnValue(undefined) } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MESHBOARD_LANGUAGE, useValue: language.asReadonly() },
      ]
    });
  }

  beforeEach(() => language.set('en'));
  afterEach(() => TestBed.resetTestingModule());

  it('shows the load error in the new language without loading again', async () => {
    setup([{ attributePath: 'other' }]);
    const fixture = TestBed.createComponent(PieChartWidgetComponent);
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('Configured fields not found in query result');
    expect(execute).toHaveBeenCalledTimes(1);

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Konfigurierte Felder wurden im Abfrageergebnis nicht gefunden');
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('relabels slices and reformats values without loading again', async () => {
    setup([{ attributePath: 'state' }, { attributePath: 'count' }]);
    const cmp = TestBed.createComponent(PieChartWidgetComponent).componentInstance;
    cmp.config = config;
    await (cmp as unknown as { loadData(): Promise<void> }).loadData();
    expect(cmp.chartData().map(item => item.category)).toEqual(['In operation']);
    expect(cmp.formatValue(1234.5)).toBe('1,234.5');

    language.set('de');

    expect(cmp.chartData().map(item => item.category)).toEqual(['In Betrieb']);
    expect(cmp.formatValue(1234.5)).toBe('1.234,5');
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
