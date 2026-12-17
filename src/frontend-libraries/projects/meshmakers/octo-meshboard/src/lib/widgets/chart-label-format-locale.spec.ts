import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { QueryExecutorService } from '../services/query-executor.service';
import { MeshBoardDataService } from '../services/meshboard-data.service';
import { MeshBoardStateService } from '../services/meshboard-state.service';
import { MeshBoardVariableService } from '../services/meshboard-variable.service';
import { HeatmapWidgetComponent } from './heatmap-widget/heatmap-widget.component';
import { PieChartWidgetComponent } from './pie-chart-widget/pie-chart-widget.component';
import { HeatmapWidgetConfig, PieChartWidgetConfig } from '../models/meshboard.models';

/**
 * AB#11195 sweep after Ariadne's finding (comment 6773411): Kendo formats chart labels through a
 * `content` callback when it draws, and redraws them only for a changed input. A live format-locale
 * switch must therefore hand the chart a new label input, without loading the data again.
 */
describe('chart labels follow a live MM_FORMAT_LOCALE switch (AB#11195)', () => {
  const formatLocale = signal('de-AT');
  const execute = vi.fn();

  beforeEach(() => {
    formatLocale.set('de-AT');
    execute.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: QueryExecutorService, useValue: { execute } },
        { provide: MeshBoardDataService, useValue: {} },
        {
          provide: MeshBoardStateService,
          useValue: {
            resolveStreamDataScope: vi.fn().mockReturnValue({ kind: 'unscoped' }),
            resolveStreamDataTimeArgs: vi.fn().mockReturnValue(undefined),
            resolveStreamDataRtIds: vi.fn().mockReturnValue(undefined),
            timeZoneMode: vi.fn().mockReturnValue('utc'),
            getVariables: vi.fn().mockReturnValue([])
          }
        },
        { provide: MeshBoardVariableService, useValue: { convertToFieldFilterDto: vi.fn().mockReturnValue(undefined) } },
        { provide: MM_FORMAT_LOCALE, useValue: formatLocale }
      ]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('pie chart: a new label options object whose content formats in the new locale', () => {
    const cmp = TestBed.createComponent(PieChartWidgetComponent).componentInstance;
    cmp.config = {
      id: 'p1', type: 'pieChart', title: 'Pie', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'runtime' },
      chartType: 'pie', categoryField: 'state', valueField: 'count', showLabels: true
    } as PieChartWidgetConfig;
    (cmp as unknown as { updateLabelSettings(): void }).updateLabelSettings();
    const label = { category: 'Running', value: 1234567 };

    const before = cmp.labelSettings();
    expect(before.content(label)).toBe(`Running: ${(1234567).toLocaleString('de-AT')}`);

    formatLocale.set('en-US');
    const after = cmp.labelSettings();

    expect(after).not.toBe(before);
    expect(after.content(label)).toBe('Running: 1,234,567');
    expect(execute).not.toHaveBeenCalled();
  });

  it('heatmap: a new cell label callback that formats in the new locale', () => {
    const cmp = TestBed.createComponent(HeatmapWidgetComponent).componentInstance;
    cmp.config = {
      id: 'h1', type: 'heatmap', title: 'Heat', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'streamData' },
      decimalPlaces: 1
    } as HeatmapWidgetConfig;

    const before = cmp.cellLabelContentForLocale();
    expect(before({ value: 1234.5 })).toBe((1234.5).toLocaleString('de-AT', { maximumFractionDigits: 1 }));

    formatLocale.set('en-US');
    const after = cmp.cellLabelContentForLocale();

    expect(after).not.toBe(before);
    expect(after({ value: 1234.5 })).toBe('1,234.5');
    expect(execute).not.toHaveBeenCalled();
  });
});
