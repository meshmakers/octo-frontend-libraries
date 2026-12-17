import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ChartComponent } from '@progress/kendo-angular-charts';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { BarChartWidgetComponent } from './bar-chart-widget.component';
import { QueryExecutorService } from '../../services/query-executor.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { BarChartType, BarChartWidgetConfig } from '../../models/meshboard.models';

type LabelFn = (e: { value: unknown }) => string;

/**
 * AB#11216: the 100% stacked bar and column types draw every category as 100% with a percent value axis
 * (before: the string stack `'100%'`, a Kendo stack group, drew an absolute stack with a number axis).
 * The chart is rendered by Kendo and its SVG axis labels are read; the ordinary stacked types are unchanged.
 */
describe('bar chart 100% stacks (AB#11216)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const formatLocale = signal('en-US');

  function configure(withToken: boolean): void {
    TestBed.configureTestingModule({
      imports: [BarChartWidgetComponent],
      providers: [
        { provide: QueryExecutorService, useValue: { execute: vi.fn() } },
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

  /**
   * Renders a bar chart of two series over two categories: A = 30 + 70 (sum 100), B = 300 + 100 (sum 400).
   * The data load is stubbed, the series are set directly.
   */
  function render(chartType: BarChartType, series: unknown[] = [
    { name: 'PV', data: [30, 300] },
    { name: 'Grid', data: [70, 100] }
  ]): { fixture: ComponentFixture<BarChartWidgetComponent>; cmp: BarChartWidgetComponent } {
    const fixture = TestBed.createComponent(BarChartWidgetComponent);
    const cmp = fixture.componentInstance;
    cmp.config = {
      id: 'b1', type: 'barChart', title: 'Bar', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'persistentQuery', queryRtId: 'q1', queryFamily: 'runtime' },
      chartType, categoryField: 'state', series: [{ field: 'pv', name: 'PV' }, { field: 'grid', name: 'Grid' }]
    } as BarChartWidgetConfig;
    const internals = cmp as unknown as {
      loadData: () => Promise<void>;
      _categories: { set(v: string[]): void };
      _seriesData: { set(v: unknown[]): void };
    };
    internals.loadData = () => Promise.resolve();
    internals._categories.set(['A', 'B']);
    internals._seriesData.set(series);
    fixture.detectChanges();
    return { fixture, cmp };
  }

  /**
   * The main value axis as the Kendo chart instance laid it out: its range and the texts of its labels. jsdom
   * draws no SVG text, so the axis is read from the chart model (`findAxisByName`, the axis' label elements).
   */
  async function drawnValueAxis(fixture: ComponentFixture<BarChartWidgetComponent>, name = 'primary'): Promise<{ max: number; labels: string[] }> {
    // Kendo creates the chart instance after two throttled option streams (auditTime 1000/60 ms each).
    await new Promise(resolve => setTimeout(resolve, 150));
    const chart = fixture.debugElement.query(By.directive(ChartComponent));
    expect(chart, 'kendo-chart rendered').not.toBeNull();
    const component = chart.componentInstance as ChartComponent;
    expect(component.instance, 'Kendo chart instance created').toBeTruthy();
    const axis = component.findAxisByName(name) as unknown as { range(): { min: number; max: number }; _axis: { labels: { text: string }[] } };
    return { max: axis.range().max, labels: axis._axis.labels.map(l => l.text) };
  }

  /** The series as Kendo got them in its configuration store. */
  function storeSeries(fixture: ComponentFixture<BarChartWidgetComponent>): { stack?: unknown }[] {
    const chart = fixture.debugElement.query(By.directive(ChartComponent));
    return ((chart.componentInstance as ChartComponent).configurationService.store as { series?: { stack?: unknown }[] }).series ?? [];
  }

  afterEach(() => TestBed.resetTestingModule());

  describe('with MM_FORMAT_LOCALE', () => {
    beforeEach(() => {
      formatLocale.set('en-US');
      configure(true);
    });

    for (const chartType of ['stackedColumn100', 'stackedBar100'] as const) {
      it(`${chartType}: every category is 100%, the value axis runs 0%-100% in the locale`, async () => {
        const { fixture } = render(chartType);
        expect(storeSeries(fixture).map(s => s.stack)).toEqual([{ type: '100%' }, { type: '100%' }]);
        const axis = await drawnValueAxis(fixture);
        // Every category is scaled to 1 (= 100%); B sums to 400, so an absolute stack would reach 400.
        expect(axis.max).toBe(1);
        expect(axis.labels.length).toBeGreaterThan(1);
        expect(axis.labels.every(t => /^\d+%$/.test(t)), axis.labels.join(' | ')).toBe(true);
        expect(axis.labels).toContain('0%');
        expect(axis.labels).toContain('100%');
      });
    }

    it('follows the format locale (de-AT percent)', async () => {
      formatLocale.set('de-AT');
      const { fixture } = render('stackedColumn100');
      const percent100 = (1).toLocaleString('de-AT', { style: 'percent', maximumFractionDigits: 0 });
      expect((await drawnValueAxis(fixture)).labels).toContain(percent100);
    });

    for (const chartType of ['stackedColumn', 'stackedBar'] as const) {
      it(`${chartType}: an ordinary stack still draws absolute values with a number axis`, async () => {
        const { fixture } = render(chartType);
        expect(storeSeries(fixture).map(s => s.stack)).toEqual([true, true]);
        const axis = await drawnValueAxis(fixture);
        // B sums to 400: the number axis reaches at least 400.
        expect(axis.max).toBeGreaterThanOrEqual(400);
        expect(axis.labels.some(t => t.includes('%')), axis.labels.join(' | ')).toBe(false);
        expect(axis.labels).toContain('400');
      });
    }

    for (const chartType of ['stackedColumn100', 'stackedBar100'] as const) {
      it(`${chartType}: a line without "secondary axis" is drawn on the second axis, the bars keep 0%-100%`, async () => {
        const { fixture, cmp } = render(chartType, [
          { name: 'PV', data: [30, 300] },
          { name: 'Grid', data: [70, 100] },
          // "as line", the secondary-axis checkbox left off: absolute values far above 1.
          { name: 'Load', data: [400, 250], asLine: true }
        ]);
        expect(cmp.hasSecondaryAxis()).toBe(true);
        expect(storeSeries(fixture).map(s => (s as { axis?: string }).axis)).toEqual(['primary', 'primary', 'secondary']);
        expect(storeSeries(fixture).map(s => s.stack)).toEqual([{ type: '100%' }, { type: '100%' }, false]);
        const primary = await drawnValueAxis(fixture);
        // The line does not stretch the percent axis (before: 0-400, labels such as `40,000%`).
        expect(primary.max).toBe(1);
        expect(primary.labels.every(t => /^\d+%$/.test(t)), primary.labels.join(' | ')).toBe(true);
        expect(primary.labels).toContain('100%');
        const secondary = await drawnValueAxis(fixture, 'secondary');
        // The second axis carries the line with its own number range.
        expect(secondary.max).toBeGreaterThanOrEqual(400);
        expect(secondary.labels.some(t => t.includes('%')), secondary.labels.join(' | ')).toBe(false);
        expect(secondary.labels).toContain('400');
      });
    }

    it('stackedColumn: a line without "secondary axis" stays on the primary number axis', async () => {
      const { fixture, cmp } = render('stackedColumn', [
        { name: 'PV', data: [30, 300] },
        { name: 'Load', data: [400, 250], asLine: true }
      ]);
      expect(cmp.hasSecondaryAxis()).toBe(false);
      expect(storeSeries(fixture).map(s => (s as { axis?: string }).axis)).toEqual(['primary', 'primary']);
      expect((await drawnValueAxis(fixture)).max).toBeGreaterThanOrEqual(400);
    });

    it('the second value axis of a line on a 100% stack shows numbers, not percent', () => {
      const { cmp } = render('stackedColumn100');
      const content = (cmp.secondaryValueAxisLabels() as { content?: LabelFn }).content;
      expect(content?.({ value: 50000 })).toBe('50,000');
    });
  });

  describe('without MM_FORMAT_LOCALE', () => {
    beforeEach(() => configure(false));

    it('stackedColumn100 still draws a 100% stack (Kendo P0 axis)', async () => {
      const { fixture } = render('stackedColumn100');
      const axis = await drawnValueAxis(fixture);
      expect(axis.max).toBe(1);
      expect(axis.labels.length).toBeGreaterThan(1);
      expect(axis.labels.every(t => t.endsWith('%')), axis.labels.join(' | ')).toBe(true);
    });

    it('the second value axis keeps numbers on a 100% stack and Kendo defaults otherwise', () => {
      const stacked100 = render('stackedBar100').cmp;
      expect(stacked100.secondaryValueAxisLabels()).toEqual({ color: stacked100['chartTheme']().muted, format: '{0}' });
      const stacked = render('stackedBar').cmp;
      expect(stacked.secondaryValueAxisLabels()).toEqual({ color: stacked['chartTheme']().muted });
    });
  });
});
