import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { QueryExecutorService } from '../services/query-executor.service';
import { MeshBoardDataService } from '../services/meshboard-data.service';
import { MeshBoardStateService } from '../services/meshboard-state.service';
import { MeshBoardVariableService } from '../services/meshboard-variable.service';
import { BarChartWidgetComponent } from './bar-chart-widget/bar-chart-widget.component';
import { LineChartWidgetComponent } from './line-chart-widget/line-chart-widget.component';
import { HeatmapWidgetComponent } from './heatmap-widget/heatmap-widget.component';
import { BarChartWidgetConfig, HeatmapWidgetConfig, LineChartWidgetConfig } from '../models/meshboard.models';
import { chartAxisNumberLabel, chartIntegerDataLabel, heatmapDayLabel } from '../utils/chart-locale-labels';

type LabelFn = (e: { value: unknown }) => string;

/**
 * AB#11195, Ariadne's finding (comment 6773557): the bar data labels (Kendo `{0:n0}`), the bar and
 * line value axes (Kendo default, ungrouped) and the heatmap day axis (ISO) did not follow the format
 * locale. With a host `MM_FORMAT_LOCALE` they format through `content` callbacks that are new per
 * locale (a live switch redraws without loading the data again); without the token the earlier
 * output stays exactly as it was.
 */
describe('chart axis and data labels in the host format locale (AB#11195)', () => {
  // MM_FORMAT_LOCALE accepts only a locale with Angular locale data (as the hosts register it).
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const formatLocale = signal('de-AT');
  const execute = vi.fn();
  const deAt = (value: number, digits: number): string => value.toLocaleString('de-AT', { maximumFractionDigits: digits });

  function configure(withToken: boolean): void {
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
        ...(withToken ? [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }] : [])
      ]
    });
  }

  function bar(overrides: Partial<BarChartWidgetConfig> = {}): BarChartWidgetComponent {
    const cmp = TestBed.createComponent(BarChartWidgetComponent).componentInstance;
    cmp.config = {
      id: 'b1', type: 'barChart', title: 'Bar', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'runtime' },
      chartType: 'column', categoryField: 'state', series: [{ field: 'count', name: 'Count' }],
      showDataLabels: true, dataLabelSuffix: ' kWh',
      ...overrides
    } as BarChartWidgetConfig;
    return cmp;
  }

  function line(): LineChartWidgetComponent {
    const cmp = TestBed.createComponent(LineChartWidgetComponent).componentInstance;
    cmp.config = {
      id: 'l1', type: 'lineChart', title: 'Line', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'streamData' }
    } as LineChartWidgetConfig;
    return cmp;
  }

  function heatmap(): HeatmapWidgetComponent {
    const cmp = TestBed.createComponent(HeatmapWidgetComponent).componentInstance;
    cmp.config = {
      id: 'h1', type: 'heatmap', title: 'Heat', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'streamData' }
    } as HeatmapWidgetConfig;
    return cmp;
  }

  const axisContent = (labels: object): LabelFn | undefined => (labels as { content?: LabelFn }).content;

  afterEach(() => TestBed.resetTestingModule());

  describe('with MM_FORMAT_LOCALE', () => {
    beforeEach(() => {
      formatLocale.set('de-AT');
      execute.mockReset();
      configure(true);
    });

    it('bar data labels: integer, grouped, suffix in de-AT, then en-US after a live switch', () => {
      const cmp = bar();
      const before = cmp.dataLabelContent() as LabelFn;
      expect(before({ value: 1234567.4 })).toBe(`${deAt(1234567, 0)} kWh`);
      expect(before({ value: null })).toBe('');

      formatLocale.set('en-US');
      const after = cmp.dataLabelContent() as LabelFn;

      expect(after).not.toBe(before);
      expect(after({ value: 1234567.4 })).toBe('1,234,567 kWh');
      expect(execute).not.toHaveBeenCalled();
    });

    it('bar value axis: grouped numbers in de-AT, then en-US, keeping the theme colour', () => {
      const cmp = bar();
      const before = cmp.valueAxisLabels();
      expect(before.color).toBe(cmp['chartTheme']().muted);
      expect(axisContent(before)?.({ value: 500000 })).toBe(deAt(500000, 6));

      formatLocale.set('en-US');
      const after = cmp.valueAxisLabels();

      expect(after).not.toBe(before);
      expect(axisContent(after)?.({ value: 500000 })).toBe('500,000');
      expect(axisContent(after)?.({ value: 0.25 })).toBe('0.25');
      expect(execute).not.toHaveBeenCalled();
    });

    it('line value axis: grouped numbers in de-AT, then en-US', () => {
      const cmp = line();
      const before = cmp.valueAxisLabels();
      expect(axisContent(before)?.({ value: 3000000 })).toBe(deAt(3000000, 6));

      formatLocale.set('en-US');
      const after = cmp.valueAxisLabels();

      expect(after).not.toBe(before);
      expect(axisContent(after)?.({ value: 3000000 })).toBe('3,000,000');
      expect(execute).not.toHaveBeenCalled();
    });

    it('heatmap day axis: a short date in de-AT, then en-US', () => {
      const cmp = heatmap();
      const before = cmp.xLabelContentForLocale();
      expect(before({ value: '2026-12-16' })).toBe(new Intl.DateTimeFormat('de-AT', { dateStyle: 'short', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 16)));

      formatLocale.set('en-US');
      const after = cmp.xLabelContentForLocale();

      expect(after).not.toBe(before);
      expect(after({ value: '2026-12-16' })).toBe('12/16/26');
      expect(after({ value: '2026-03-08 00-15' })).toBe('03/08 00-15');
      expect(execute).not.toHaveBeenCalled();
    });
  });

  describe('without MM_FORMAT_LOCALE (the output before AB#11195)', () => {
    beforeEach(() => configure(false));

    it('bar data labels keep the Kendo format {0:n0} with suffix and no callback', () => {
      const cmp = bar();
      expect(cmp.dataLabelContent()).toBeUndefined();
      expect(cmp.dataLabelFormat()).toBe('{0:n0} kWh');
    });

    it('bar and line value axes keep only the theme colour (Kendo default labels)', () => {
      const barCmp = bar();
      expect(barCmp.valueAxisLabels()).toEqual({ color: barCmp['chartTheme']().muted });
      const lineCmp = line();
      expect(lineCmp.valueAxisLabels()).toEqual({ color: lineCmp['chartTheme']().muted });
    });

    it('heatmap day axis keeps the ISO text', () => {
      const cmp = heatmap();
      expect(cmp.xLabelContentForLocale()).toBe(cmp.xLabelContent);
      expect(cmp.xLabelContentForLocale()({ value: '2026-12-16' })).toBe('2026-12-16');
      expect(cmp.xLabelContentForLocale()({ value: '2026-03-08 00-15' })).toBe('03-08 00-15');
    });
  });

  describe('label helpers', () => {
    it('leave texts that are no day and impossible days as they are', () => {
      expect(heatmapDayLabel('Week 51', 'en-US')).toBe('Week 51');
      expect(heatmapDayLabel('2026-02-30', 'en-US')).toBe('2026-02-30');
    });

    it('show a non-number axis or data value as Kendo would, or not at all', () => {
      expect(chartAxisNumberLabel('en-US')({ value: 'n/a' })).toBe('n/a');
      expect(chartIntegerDataLabel('en-US', '')({ value: undefined })).toBe('');
    });
  });
});
