import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ChartComponent } from '@progress/kendo-angular-charts';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { QueryExecutorService } from '../services/query-executor.service';
import { MeshBoardDataService } from '../services/meshboard-data.service';
import { MeshBoardStateService } from '../services/meshboard-state.service';
import { MeshBoardVariableService } from '../services/meshboard-variable.service';
import { BarChartWidgetComponent } from './bar-chart-widget/bar-chart-widget.component';
import { LineChartWidgetComponent } from './line-chart-widget/line-chart-widget.component';
import { HeatmapWidgetComponent } from './heatmap-widget/heatmap-widget.component';
import { BarChartWidgetConfig, HeatmapWidgetConfig, LineChartWidgetConfig } from '../models/meshboard.models';
import { chartAxisNumberLabel, chartIntegerDataLabel, chartValueAxisLabel, heatmapDayLabel, isKendoStack100 } from '../utils/chart-locale-labels';
import { formatInstant } from '../utils/meshboard-datetime';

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
  /** The board's date format (formatBoardDate: 2-digit day and month, numeric year) of a calendar day in UTC. */
  const boardDay = (y: number, m: number, d: number, locale: string): string | null =>
    formatInstant(new Date(Date.UTC(y, m - 1, d)), 'utc', { day: '2-digit', month: '2-digit', year: 'numeric' }, locale);

  /**
   * Renders a bar chart with data labels and returns what its `kendo-chart-series-item-labels` bound:
   * the labels settings component writes its inputs into the chart's configuration store
   * (`series[0].labels`). Kendo does not project the settings elements into the DOM, so they are read
   * from the chart. The data load is stubbed; one series is set directly.
   */
  function renderedBarLabels(chartType: BarChartWidgetConfig['chartType'] = 'column'): { content?: LabelFn; format?: string } {
    return renderedBar(chartType).labels;
  }

  /** Renders a bar chart (see {@link renderedBarLabels}) and returns its data labels and value axes from the store. */
  function renderedBar(chartType: BarChartWidgetConfig['chartType']): {
    labels: { content?: LabelFn; format?: string };
    valueAxes: { labels?: { content?: LabelFn; format?: string } }[];
    stack: unknown;
  } {
    const fixture = TestBed.createComponent(BarChartWidgetComponent);
    const cmp = fixture.componentInstance;
    cmp.config = {
      id: 'b1', type: 'barChart', title: 'Bar', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'runtime' },
      chartType, categoryField: 'state', series: [{ field: 'count', name: 'Count' }],
      showDataLabels: true, dataLabelSuffix: ' kWh'
    } as BarChartWidgetConfig;
    const internals = cmp as unknown as {
      loadData: () => Promise<void>;
      _categories: { set(v: string[]): void };
      _seriesData: { set(v: unknown[]): void };
    };
    internals.loadData = () => Promise.resolve();
    internals._categories.set(['A']);
    internals._seriesData.set([{ name: 'Count', data: [1234567.4] }]);
    fixture.detectChanges();
    const chart = fixture.debugElement.query(By.directive(ChartComponent));
    expect(chart).not.toBeNull();
    const store = (chart.componentInstance as ChartComponent).configurationService.store as {
      series?: { labels?: { content?: LabelFn; format?: string; visible?: boolean }; stack?: unknown }[];
      valueAxis?: { labels?: { content?: LabelFn; format?: string } } | { labels?: { content?: LabelFn; format?: string } }[];
    };
    expect(store.series).toHaveLength(1);
    const labels = store.series?.[0].labels;
    expect(labels?.visible).toBe(true);
    const valueAxes = store.valueAxis === undefined ? [] : Array.isArray(store.valueAxis) ? store.valueAxis : [store.valueAxis];
    return { labels: labels ?? {}, valueAxes, stack: store.series?.[0].stack };
  }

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

    it('heatmap day axis: the board date format in de-AT, then en-US', () => {
      const cmp = heatmap();
      const before = cmp.xLabelContentForLocale();
      expect(before({ value: '2026-12-16' })).toBe(boardDay(2026, 12, 16, 'de-AT'));

      formatLocale.set('en-US');
      const after = cmp.xLabelContentForLocale();

      expect(after).not.toBe(before);
      expect(after({ value: '2026-12-16' })).toBe('12/16/2026');
      expect(after({ value: '2026-03-08 00-15' })).toBe('03/08/2026 00-15');
      expect(execute).not.toHaveBeenCalled();
    });

    it.each(['de-AT', 'en-US'])('heatmap day axis and cell tooltip show the same day as formatInstant (%s)', (locale) => {
      formatLocale.set(locale);
      const cmp = heatmap();
      const axis = cmp.xLabelContentForLocale();
      const day = boardDay(2026, 3, 8, locale);

      expect(axis({ value: '2026-03-08' })).toBe(day);
      expect(cmp.tooltipDay('2026-03-08')).toBe(day);
      expect(axis({ value: '2026-03-08 00-15' })).toBe(`${day} 00-15`);
      expect(cmp.tooltipDay('2026-03-08 00-15')).toBe(`${day} 00-15`);
      // A single-day sub-hour bucket has no day part: both keep the bucket text.
      expect(axis({ value: '00-15' })).toBe('00-15');
      expect(cmp.tooltipDay('00-15')).toBe('00-15');
    });

    it('bar chart renders the data labels with the per-locale content callback, not a Kendo format', () => {
      const labels = renderedBarLabels();
      expect(labels.format).toBeUndefined();
      expect(labels.content?.({ value: 1234567.4 })).toBe(`${deAt(1234567, 0)} kWh`);
    });

    // AB#11216: the `*100` chart types bind `{ type: '100%' }` (before: the string `'100%'`, a Kendo stack
    // group drawn as an absolute stack). Kendo draws them as 100% stacks with `P0` value axes; the axis
    // callback keeps that meaning in the locale, the data labels keep the raw value.
    for (const chartType of ['stackedColumn100', 'stackedBar100'] as const) {
      it(`${chartType}: a real 100% stack with a percent value axis and raw data labels`, () => {
        formatLocale.set('en-US');
        const rendered = renderedBar(chartType);
        expect(rendered.stack).toEqual({ type: '100%' });
        expect(isKendoStack100(rendered.stack)).toBe(true);
        expect(rendered.valueAxes.length).toBeGreaterThan(0);
        for (const axis of rendered.valueAxes) {
          expect(axis.labels?.format).toBeUndefined();
          expect(axis.labels?.content?.({ value: 0.5 })).toBe('50%');
        }
        expect(rendered.labels.content?.({ value: 1234567.4 })).toBe('1,234,567 kWh');
      });
    }

    for (const chartType of ['stackedColumn', 'stackedBar'] as const) {
      it(`${chartType}: an ordinary stack keeps number value axes (unchanged by AB#11216)`, () => {
        formatLocale.set('en-US');
        const rendered = renderedBar(chartType);
        expect(rendered.stack).toBe(true);
        for (const axis of rendered.valueAxes) {
          expect(axis.labels?.content?.({ value: 500000 })).toBe('500,000');
        }
      });
    }

    it('bar value axis of a stack Kendo draws as 100%: a percent like Kendo P0, in the locale', () => {
      const cmp = bar({ chartType: 'stackedColumn100' });
      Object.defineProperty(cmp, 'stackConfig', { value: () => ({ type: '100%' }) });
      const percentDeAt = (value: number): string => value.toLocaleString('de-AT', { style: 'percent', maximumFractionDigits: 0 });
      const before = axisContent(cmp.valueAxisLabels());
      expect(before?.({ value: 0.2 })).toBe(percentDeAt(0.2));
      expect(before?.({ value: 1 })).toBe(percentDeAt(1));

      formatLocale.set('en-US');
      const after = axisContent(cmp.valueAxisLabels());
      expect(after?.({ value: 0.2 })).toBe('20%');
      expect(after?.({ value: 0.4 })).toBe('40%');
      expect(after?.({ value: 1 })).toBe('100%');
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
      const stacked100 = bar({ chartType: 'stackedBar100' });
      expect(stacked100.valueAxisLabels()).toEqual({ color: stacked100['chartTheme']().muted });
    });

    it('heatmap day axis keeps the ISO text', () => {
      const cmp = heatmap();
      expect(cmp.xLabelContentForLocale()).toBe(cmp.xLabelContent);
      expect(cmp.xLabelContentForLocale()({ value: '2026-12-16' })).toBe('2026-12-16');
      expect(cmp.xLabelContentForLocale()({ value: '2026-03-08 00-15' })).toBe('03-08 00-15');
    });

    it('heatmap cell tooltip keeps the raw ISO day', () => {
      const cmp = heatmap();
      expect(cmp.dayLabel()).toBeNull();
      expect(cmp.tooltipDay('2026-12-16')).toBe('2026-12-16');
      expect(cmp.tooltipDay('2026-03-08 00-15')).toBe('2026-03-08 00-15');
    });

    it('bar chart renders the data labels with the Kendo format and no content callback', () => {
      const labels = renderedBarLabels();
      expect(labels.content).toBeUndefined();
      expect(labels.format).toBe('{0:n0} kWh');
    });
  });

  describe('label helpers', () => {
    it('leave texts that are no day and impossible days as they are', () => {
      expect(heatmapDayLabel('Week 51', 'en-US')).toBe('Week 51');
      expect(heatmapDayLabel('2026-02-30', 'en-US')).toBe('2026-02-30');
    });

    it('treat only the object stack { type: "100%" } as a Kendo 100% stack', () => {
      expect(isKendoStack100({ type: '100%' })).toBe(true);
      expect(isKendoStack100('100%')).toBe(false);
      expect(isKendoStack100(true)).toBe(false);
      expect(isKendoStack100(false)).toBe(false);
      expect(isKendoStack100(null)).toBe(false);
      expect(isKendoStack100({ group: 'g' })).toBe(false);
      expect(chartValueAxisLabel('en-US', { type: '100%' })({ value: 0.25 })).toBe('25%');
      expect(chartValueAxisLabel('en-US', '100%')({ value: 0.25 })).toBe('0.25');
      expect(chartValueAxisLabel('en-US', { type: '100%' })({ value: 'n/a' })).toBe('n/a');
    });

    it('show a non-number axis or data value as Kendo would, or not at all', () => {
      expect(chartAxisNumberLabel('en-US')({ value: 'n/a' })).toBe('n/a');
      expect(chartIntegerDataLabel('en-US', '')({ value: undefined })).toBe('');
    });
  });
});
