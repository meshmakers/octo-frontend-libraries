import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, computed, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HeatmapWidgetConfig, HeatmapColorScheme, MeshBoardTimeZoneMode, PersistentQueryDataSource, WidgetFilterConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { ChartsModule } from '@progress/kendo-angular-charts';
import { QueryExecutorService, QueryResultRow, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { emptyQueryExecutionResult } from '../../utils/stream-data-scope';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { catchError, firstValueFrom } from 'rxjs';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { findCellForField, formatWidgetNumber, matchesAttributePath } from '../../utils/widget-data-utils';
import { toInstant } from '../../utils/meshboard-datetime';
import { injectChartTheme } from '../../utils/chart-theme';
import { heatmapDayLabel } from '../../utils/chart-locale-labels';
import { injectMmHostFormatLocale } from '@meshmakers/shared-ui';
import {
  aggregateHeatmapEntries,
  HeatmapEntry,
  heatmapBucketShiftMs,
  heatmapHourSlot,
  DEFAULT_HEATMAP_TIME_WINDOW_MESSAGES,
  HEATMAP_TIME_WINDOW_I18N_AREA,
  heatmapTimeWindowLabel,
  hourSlotIndex,
  hourSlotIndices,
  hourSlotLabel,
  resolveHeatmapTimeWindow,
  toFiniteNumber
} from './heatmap-buckets';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { injectMeshBoardFormatLocale } from '../../utils/meshboard-language';

/** Translation area of the heatmap widget: keys `MM.OCTO_MESHBOARD.HEATMAP_WIDGET.<member>`. */
export const HEATMAP_WIDGET_I18N_AREA = 'HEATMAP_WIDGET';
/** English defaults of the heatmap widget texts (mirrored in i18n/en.json). */
export const DEFAULT_HEATMAP_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load data',
  ownWindow: 'This widget uses its own time window instead of the board time filter.',
  noData: 'No data',
  value: 'Value: {value}',
};

/**
 * A single cell in the heatmap grid
 */
interface HeatmapDataItem {
  /** X-axis: date string (e.g. '2026-01-15') */
  date: string;
  /** Y-axis: hour label (e.g. '08:00') */
  hour: string;
  /** Color intensity value; `null` = empty cell (`weightedAvg` without rows, AB#7956) */
  value: number | null;
  /** Per-cell color (transparent for no-data) */
  color: string;
}

/**
 * Color range configuration for heatmap
 */
interface HeatmapColorRange {
  from: number;
  to: number;
  color: string;
  label?: string;
}

const COLOR_SCHEMES: Record<HeatmapColorScheme, (min: number, max: number) => HeatmapColorRange[]> = {
  green: (min, max) => buildGradientRanges(min, max, ['#e8f5e9', '#a5d6a7', '#66bb6a', '#2e7d32', '#1b5e20']),
  redGreen: (min, max) => buildGradientRanges(min, max, ['#ef5350', '#ff8a65', '#fff176', '#aed581', '#66bb6a']),
  blue: (min, max) => buildGradientRanges(min, max, ['#e3f2fd', '#90caf9', '#42a5f5', '#1565c0', '#0d47a1']),
  heat: (min, max) => buildGradientRanges(min, max, ['#fff9c4', '#ffcc02', '#ff9800', '#f44336', '#b71c1c'])
};

/**
 * Fixed band colors for the `threshold` color mode: a cell equal to the target
 * is "ok" (green), below it "warn" (amber), above it "high" (red).
 */
const THRESHOLD_COLORS = Object.freeze({
  ok: '#2e7d32',
  warn: '#ffb300',
  high: '#c62828'
});

function buildGradientRanges(min: number, max: number, colors: string[]): HeatmapColorRange[] {
  if (max <= min) {
    return [{ from: min, to: min + 1, color: colors[0] }];
  }
  const step = (max - min) / colors.length;
  return colors.map((color, i) => ({
    from: min + i * step,
    to: min + (i + 1) * step,
    color
  }));
}

@Component({
  selector: 'mm-heatmap-widget',
  standalone: true,
  imports: [
    CommonModule,
    ChartsModule,
    WidgetNotConfiguredComponent,
    WidgetLoadingComponent
  ],
  template: `
    <div class="heatmap-widget" [class.loading]="isLoading()" [class.error]="error()">
      @if (isNotConfigured()) {
        <mm-widget-not-configured></mm-widget-not-configured>
      } @else if (isLoading()) {
        <mm-widget-loading />
      } @else if (error()) {
        <div class="error-message">
          <span>{{ error() }}</span>
        </div>
      } @else {
        @if (timeWindowLabel(); as windowLabel) {
          <span class="time-window-badge"
                [title]="texts().ownWindow">{{ windowLabel }}</span>
        }
        <kendo-chart class="chart-container">
          <kendo-chart-x-axis>
            <kendo-chart-x-axis-item [categories]="xCategories()" [title]="{ text: '' }">
              <kendo-chart-x-axis-item-labels
                [rotation]="-45"
                [color]="chartTheme().muted"
                [content]="xLabelContentForLocale()">
              </kendo-chart-x-axis-item-labels>
            </kendo-chart-x-axis-item>
          </kendo-chart-x-axis>

          <kendo-chart-y-axis>
            <kendo-chart-y-axis-item [categories]="yCategories()" [title]="{ text: '' }" [labels]="{ color: chartTheme().muted }">
            </kendo-chart-y-axis-item>
          </kendo-chart-y-axis>

          <kendo-chart-series>
            <kendo-chart-series-item
              type="heatmap"
              [data]="heatmapData()"
              xField="date"
              yField="hour"
              field="value"
              colorField="color">
              <kendo-chart-series-item-labels [content]="cellLabelContentForLocale()">
              </kendo-chart-series-item-labels>
            </kendo-chart-series-item>
          </kendo-chart-series>

          <kendo-chart-legend
            [visible]="config.showLegend !== false"
            [position]="config.legendPosition ?? 'bottom'"
            [labels]="{ color: chartTheme().text }">
          </kendo-chart-legend>

          <kendo-chart-tooltip>
            <ng-template kendoChartSeriesTooltipTemplate let-value="value" let-dataItem="dataItem">
              <div class="chart-tooltip">
                <strong>{{ tooltipDay(dataItem.date) }}</strong> {{ dataItem.hour }}<br/>
                @if (dataItem.value === null) {
                  {{ texts().noData }}
                } @else {
                  {{ valueText(formatValue(value?.value ?? value)) }}
                }
              </div>
            </ng-template>
          </kendo-chart-tooltip>
        </kendo-chart>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .heatmap-widget {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      padding: 8px;
      box-sizing: border-box;
      overflow: hidden;
    }

    .heatmap-widget.loading,
    .heatmap-widget.error {
      opacity: 0.7;
    }

    .error-message {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      width: 100%;
    }

    .error-message span {
      color: var(--kendo-color-error, #dc3545);
      font-size: 0.875rem;
    }

    .chart-container {
      width: 100%;
      height: 100%;
    }

    kendo-chart {
      width: 100%;
      height: 100%;
    }

    .time-window-badge {
      position: absolute;
      top: 4px;
      right: 6px;
      z-index: 2;
      max-width: calc(100% - 12px);
      padding: 1px 7px;
      border-radius: 9px;
      font-size: 0.7rem;
      line-height: 1.5;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--kendo-color-on-app-surface, #6c757d);
      background: color-mix(in srgb, var(--kendo-color-app-surface, #888) 12%, transparent);
      user-select: none;
    }

    .chart-tooltip {
      padding: 4px 8px;
      color: #212529;
      background: #fff;
      border-radius: 4px;
    }
  `]
})
export class HeatmapWidgetComponent implements DashboardWidget<HeatmapWidgetConfig, HeatmapDataItem[]>, OnInit, OnChanges {
  protected readonly texts: Signal<typeof DEFAULT_HEATMAP_WIDGET_MESSAGES>;
  private readonly windowTexts: Signal<typeof DEFAULT_HEATMAP_TIME_WINDOW_MESSAGES>;
  /** Locale of numbers: `MM_FORMAT_LOCALE`, else the host language (AB#11195). */
  private readonly formatLocale: Signal<string | null>;
  private readonly queryExecutor = inject(QueryExecutorService);
  /** Text / grid colours of the current theme, re-resolved on a live theme switch (AB#5568). */
  protected readonly chartTheme = injectChartTheme();
  /** The host's `MM_FORMAT_LOCALE` only (`null` without the token): the day axis labels (AB#11195). */
  private readonly hostFormatLocale = injectMmHostFormatLocale();


  private static readonly SUPPORTED_ROW_TYPES: ReadonlySet<string> = new Set([
    'RtSimpleQueryRow',
    'RtAggregationQueryRow',
    'RtGroupingAggregationQueryRow',
    'StreamDataQueryRow'
  ]);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);

  @Input() config!: HeatmapWidgetConfig;

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _heatmapData = signal<HeatmapDataItem[]>([]);
  private readonly _xCategories = signal<string[]>([]);
  private readonly _yCategories = signal<string[]>([]);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_HEATMAP_WIDGET_MESSAGES, string>>>(null);

  readonly isLoading = this._isLoading.asReadonly();
  readonly heatmapData = this._heatmapData.asReadonly();
  readonly xCategories = this._xCategories.asReadonly();
  readonly yCategories = this._yCategories.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));

  readonly data = computed(() => this._heatmapData());

  constructor() {
    this.texts = injectMeshBoardTexts(HEATMAP_WIDGET_I18N_AREA, DEFAULT_HEATMAP_WIDGET_MESSAGES);
    this.windowTexts = injectMeshBoardTexts(HEATMAP_TIME_WINDOW_I18N_AREA, DEFAULT_HEATMAP_TIME_WINDOW_MESSAGES);
    this.formatLocale = injectMeshBoardFormatLocale();
  }

  /**
   * Returns the gradient color for a filled cell based on the color scheme ranges.
   * Empty cells are made transparent by the caller ({@link isEmptyCell}).
   */
  private rangeColor(value: number, ranges: HeatmapColorRange[]): string {
    for (const range of ranges) {
      if (value >= range.from && value < range.to) return range.color;
    }
    // Value at or above the last range
    return ranges[ranges.length - 1]?.color ?? '#66bb6a';
  }

  isNotConfigured(): boolean {
    const dataSource = this.config?.dataSource;
    if (!dataSource) return true;

    if (dataSource.type === 'persistentQuery') {
      const ds = dataSource as PersistentQueryDataSource;
      return !ds.queryRtId || !this.config?.dateField;
    }

    return true;
  }

  ngOnInit(): void {
    this.loadData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.loadData();
    }
  }

  refresh(): void {
    this.loadData();
  }

  hasValidConfig(): boolean {
    if (!this.config?.dataSource) return false;

    if (this.config.dataSource.type === 'persistentQuery') {
      const ds = this.config.dataSource as PersistentQueryDataSource;
      return !!(ds.queryRtId && this.config.dateField);
    }

    return false;
  }

  formatValue(value: number): string {
    const decimals = this.config.decimalPlaces ?? 2;
    const multiplier = this.config.valueMultiplier ?? 1;
    const displayValue = value * multiplier;

    if (this.config.compactNumbers) {
      return this.formatSI(displayValue, decimals);
    }

    return formatWidgetNumber(displayValue, decimals, 'maximum', this.formatLocale());
  }

  /**
   * Formats a number using SI prefixes (k, M, G, T).
   * E.g. 13600 → "13.6k", 13600000 → "13.6M"
   */
  private formatSI(value: number, decimals: number): string {
    const abs = Math.abs(value);
    const siPrefixes: [number, string][] = [
      [1e12, 'T'],
      [1e9, 'G'],
      [1e6, 'M'],
      [1e3, 'k']
    ];

    for (const [threshold, prefix] of siPrefixes) {
      if (abs >= threshold) {
        const scaled = value / threshold;
        return formatWidgetNumber(scaled, decimals, 'maximum', this.formatLocale()) + prefix;
      }
    }

    return formatWidgetNumber(value, decimals, 'maximum', this.formatLocale());
  }

  cellLabelContent = (e: { value: number | null }): string => {
    if (this.isEmptyCell(e.value)) return '';
    return this.formatValue(e.value as number);
  };

  /**
   * The cell label callback bound to the chart: a new function per format locale. Kendo formats the
   * labels when it draws and redraws them only for a changed input, so a live locale switch needs a
   * new callback (AB#11195).
   */
  readonly cellLabelContentForLocale = computed(() => {
    this.formatLocale();
    return (e: { value: number | null }): string => this.cellLabelContent(e);
  });

  /**
   * An empty cell shows no label and no colour: `null` always; 0 too, except for `weightedAvg`,
   * where 0 is a real mean and an empty cell is `null` (AB#7956).
   */
  isEmptyCell(value: number | null | undefined): boolean {
    if (value === null || value === undefined) return true;
    return value === 0 && this.config?.aggregation !== 'weightedAvg';
  }

  /**
   * Badge text of the widget's own time window (AB#7956), e.g. `Last 30 days`; `null` when the
   * widget follows the board time filter or queries runtime data (the window binds stream data only).
   */
  /** The tooltip value line in the current language. */
  valueText(value: string): string {
    return formatMeshBoardMessage(this.texts().value, { value });
  }

  timeWindowLabel(): string | null {
    const ds = this.config?.dataSource as PersistentQueryDataSource | undefined;
    if (ds?.queryFamily === 'runtime') return null;
    return heatmapTimeWindowLabel(this.config?.timeWindow, this.windowTexts());
  }

  xLabelContent = (e: { value: string }): string => {
    // For sub-hour labels like "2026-03-08 00-15", shorten date part to "03-08 00-15"
    const match = e.value.match(/^\d{4}-(\d{2}-\d{2})\s(.+)$/);
    if (match) {
      return `${match[1]} ${match[2]}`;
    }
    return e.value;
  };

  /**
   * The day text of a cell's `date` category, shared by the day axis and the cell tooltip. With a host
   * `MM_FORMAT_LOCALE` the board's date format in that locale (`16.12.2026` / `12/16/2026`, a sub-hour
   * bucket keeps its bucket part); `null` without the token, where axis and tooltip keep their earlier
   * ISO texts (AB#11195).
   */
  readonly dayLabel = computed((): ((date: string) => string) | null => {
    const locale = this.hostFormatLocale();
    return locale ? (date: string): string => heatmapDayLabel(date, locale) : null;
  });

  /** The tooltip day: {@link dayLabel}, or the raw ISO category without the token. */
  tooltipDay(date: string): string {
    return this.dayLabel()?.(date) ?? date;
  }

  /**
   * The day axis label callback bound to the chart: {@link dayLabel}, a new callback per locale so a
   * live switch redraws; without the token the earlier ISO text of {@link xLabelContent} (AB#11195).
   */
  readonly xLabelContentForLocale = computed(() => {
    const label = this.dayLabel();
    return label ? (e: { value: string }): string => label(e.value) : this.xLabelContent;
  });

  private async loadData(): Promise<void> {
    if (this.isNotConfigured()) {
      return;
    }

    const queryDataSource = this.config.dataSource as PersistentQueryDataSource;

    this._isLoading.set(true);
    this._error.set(null);

    try {
      const fieldFilter = this.convertFiltersToDto(this.config.filters);
      // queryFamily may be undefined for legacy widget configs — the executor
      // falls back to a one-time lookup by rtId. streamDataArgs is sent
      // unconditionally because the runtime path ignores it.
      // Entity-selector scope (AB#7721): pending → stay in the loading state and
      // send no query (the view refreshes once the scope is known); empty → render
      // the empty grid without querying the persisted (unscoped) scope.
      // Own time window (AB#7956): overrides the board time filter, so the board's
      // host-period gate (AB#7582) does not apply to this widget either.
      const ownWindow = resolveHeatmapTimeWindow(this.config.timeWindow);
      const ignoreBoardTimeFilter = ownWindow ? true : queryDataSource.ignoreTimeFilter;
      const scope = this.stateService.resolveStreamDataScope(queryDataSource.entitySelectorId, queryDataSource.queryFamily, ignoreBoardTimeFilter);
      if (scope.kind === 'pending') {
        return;
      }
      const streamDataArgs = this.buildStreamDataArgs(ownWindow);

      const result = scope.kind === 'empty'
        ? emptyQueryExecutionResult(queryDataSource.queryFamily)
        : await firstValueFrom(
          this.queryExecutor.execute(queryDataSource.queryFamily, queryDataSource.queryRtId, {
            fieldFilter: fieldFilter ?? undefined,
            streamDataArgs,
            // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
            scopeRtIds: scope.kind === 'scoped' ? scope.rtIds : undefined
          }).pipe(
            catchError(err => {
              console.error('Error loading Heatmap data:', err);
              throw err;
            })
          )
        );

      const filteredRows = result.rows.filter(row =>
        HeatmapWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? '')
      );

      this.processHeatmapData(filteredRows);

      this._isLoading.set(false);
    } catch (err) {
      console.error('Error loading Heatmap data:', err);
      this._error.set({ text: 'loadFailed' });
      this._isLoading.set(false);
    }
  }

  private buildStreamDataArgs(ownWindow?: { from: Date; to: Date }): StreamDataExecutionArgs | undefined {
    const ds = this.config.dataSource as PersistentQueryDataSource;
    const timeArgs = ownWindow ?? this.stateService.resolveStreamDataTimeArgs(ds.ignoreTimeFilter, ds.timeShift);
    const rtIds = this.stateService.resolveStreamDataRtIds(ds.entitySelectorId);
    if (!timeArgs && !rtIds) {
      return undefined;
    }
    return { ...timeArgs, rtIds };
  }

  /**
   * Processes query rows into heatmap data.
   * When dateEndField is configured, auto-detects the interval width and shows sub-hour columns.
   * Otherwise aggregates into hourly buckets.
   */
  private processHeatmapData(filteredRows: QueryResultRow[]): void {
    const dateField = this.config.dateField;
    const dateEndField = this.config.dateEndField ?? null;
    const valueField = this.config.valueField ?? null;
    const aggregation = this.config.aggregation ?? 'count';
    const weighted = aggregation === 'weightedAvg';
    const weightField = this.config.weightField ?? null;
    // Rollup rows carry the bucket END; shift them to the bucket start (AB#7956).
    const bucketShiftMs = heatmapBucketShiftMs(this.config);

    // Parse all rows: extract dateFrom, dateTo, value and weight
    interface ParsedRow { dateFrom: Date; dateTo: Date | null; numericValue: number; weight: number }
    const parsedRows: ParsedRow[] = [];

    for (const row of filteredRows) {
      let dateFrom: Date | null = null;
      let dateTo: Date | null = null;
      let numericValue = 1; // default for count
      let dateCellMatched = false;

      for (const cell of row.cells) {
        if (matchesAttributePath(cell.attributePath, dateField)) {
          dateCellMatched = true;
          dateFrom = this.parseDate(cell.value);
        } else if (dateEndField && matchesAttributePath(cell.attributePath, dateEndField)) {
          dateTo = this.parseDate(cell.value);
        } else if (valueField && matchesAttributePath(cell.attributePath, valueField)) {
          const val = cell.value;
          numericValue = typeof val === 'number' ? val : parseFloat(String(val));
          if (isNaN(numericValue)) numericValue = 0;
        }
      }

      // A null value cell is "no data" (e.g. an Integral over an empty window, AB#7975): the
      // row is skipped instead of counting as 0 in its bucket (sum/avg). The value cell is
      // resolved exactly (`findCellForField`), so a null `<field>_integral` never hides or
      // overwrites a usable `<field>`.
      // A count ignores the value; a weighted mean validates value and weight below.
      if (valueField && aggregation !== 'count' && !weighted) {
        const valueCell = findCellForField(row.cells, valueField);
        if (valueCell) {
          const val = valueCell.value;
          if (val === null || val === undefined) continue;
          numericValue = typeof val === 'number' ? val : parseFloat(String(val));
          if (isNaN(numericValue)) numericValue = 0;
        }
      }

      // Stream-data rows carry their time at top level (`row.timestamp`, see
      // QueryExecutorService.mapStreamDataRows); the cells only hold the value
      // columns. Same source the line chart uses for the bin time (AB#7938).
      // Only when no cell matched: a matching cell without a usable value drops the row.
      if (!dateCellMatched && row.timestamp && HeatmapWidgetComponent.isRowTimestampField(row, dateField)) {
        dateFrom = this.parseDate(row.timestamp);
      }

      // Weighted mean (AB#7956): Σ value / Σ weight. Each field resolves to its best cell
      // (exact name first), so a `value_sum` / `value_count` pair never cross-matches; a row
      // without a usable value or weight is skipped instead of biasing the mean.
      let weight = 1;
      if (weighted) {
        const value = toFiniteNumber(findCellForField(row.cells, valueField)?.value);
        const rowWeight = toFiniteNumber(findCellForField(row.cells, weightField)?.value);
        if (value === null || rowWeight === null) continue;
        numericValue = value;
        weight = rowWeight;
      }

      if (dateFrom) {
        if (bucketShiftMs > 0) {
          dateFrom = new Date(dateFrom.getTime() - bucketShiftMs);
        }
        parsedRows.push({ dateFrom, dateTo, numericValue, weight });
      }
    }

    if (parsedRows.length === 0) {
      this._heatmapData.set([]);
      this._xCategories.set([]);
      this._yCategories.set([]);
      return;
    }

    // Detect interval width in minutes from the first row that has both from and to
    const intervalMinutes = this.detectIntervalMinutes(parsedRows);
    const hasSubHourIntervals = dateEndField && intervalMinutes > 0 && intervalMinutes < 60;

    // Bucket on the board's timezone basis so hour-of-day / day axes match the
    // time-filter boundaries (default 'local'); using UTC here shifts a UTC+N
    // tenant's rows into the wrong hour/day.
    const mode = this.stateService.timeZoneMode();

    if (hasSubHourIntervals) {
      this.processSubHourData(parsedRows, intervalMinutes, aggregation, mode);
    } else {
      this.processHourlyData(parsedRows, aggregation, mode);
    }
  }

  /**
   * True when `dateField` refers to the top-level timestamp of a stream-data row.
   * Runtime rows are excluded so their date keeps coming only from the cells.
   */
  private static isRowTimestampField(row: QueryResultRow, dateField: string): boolean {
    return row.__typename === 'StreamDataQueryRow' && matchesAttributePath('timestamp', dateField);
  }

  /**
   * Detects the interval width in minutes from the first row with from+to.
   */
  private detectIntervalMinutes(rows: { dateFrom: Date; dateTo: Date | null }[]): number {
    for (const row of rows) {
      if (row.dateTo) {
        const diffMs = row.dateTo.getTime() - row.dateFrom.getTime();
        if (diffMs > 0) {
          return Math.round(diffMs / 60000);
        }
      }
    }
    return 60; // default: hourly
  }

  /**
   * Processes data into hourly buckets. Hour and day follow the board time zone; a DST
   * fall-back day keeps its repeated hour as its own row (`02:00 (2)`, AB#7956).
   */
  private processHourlyData(
    rows: { dateFrom: Date; numericValue: number; weight: number }[],
    aggregation: string,
    mode: MeshBoardTimeZoneMode
  ): void {
    const buckets = new Map<string, Map<number, HeatmapEntry[]>>();
    const usedSlots = new Set<number>();

    for (const { dateFrom, numericValue, weight } of rows) {
      const slot = heatmapHourSlot(dateFrom, mode);
      if (!slot) continue;
      const slotIndex = hourSlotIndex(slot);
      usedSlots.add(slotIndex);

      if (!buckets.has(slot.dateKey)) buckets.set(slot.dateKey, new Map());
      const slotMap = buckets.get(slot.dateKey)!;
      if (!slotMap.has(slotIndex)) slotMap.set(slotIndex, []);
      slotMap.get(slotIndex)!.push({ value: numericValue, weight });
    }

    const slots = hourSlotIndices(usedSlots);
    const slotLabels = slots.map(hourSlotLabel);
    const yCategories = [...slotLabels].reverse();
    const sortedDates = Array.from(buckets.keys()).sort();

    const heatmapData: HeatmapDataItem[] = [];
    for (const date of sortedDates) {
      const slotMap = buckets.get(date)!;
      slots.forEach((slotIndex, i) => {
        const value = aggregateHeatmapEntries(slotMap.get(slotIndex) ?? [], aggregation);
        heatmapData.push({ date, hour: slotLabels[i], value, color: '' });
      });
    }

    this.assignColors(heatmapData);
    this._heatmapData.set(heatmapData);
    this._xCategories.set(sortedDates);
    this._yCategories.set(yCategories);
  }

  /**
   * Processes data into sub-hour interval buckets.
   * Y-axis: hours (00:00..23:00, plus a repeated DST hour), X-axis: interval labels (e.g. "00-15", "15-30", ...).
   * For multi-day data, X-axis labels are prefixed with the date.
   */
  private processSubHourData(
    rows: { dateFrom: Date; numericValue: number; weight: number }[],
    intervalMinutes: number,
    aggregation: string,
    mode: MeshBoardTimeZoneMode
  ): void {
    const intervalsPerHour = Math.floor(60 / intervalMinutes);

    // Bucket: xKey (date+interval) -> hour slot -> entries[]
    const buckets = new Map<string, Map<number, HeatmapEntry[]>>();
    const allDates = new Set<string>();
    const usedSlots = new Set<number>();

    for (const { dateFrom, numericValue, weight } of rows) {
      const slot = heatmapHourSlot(dateFrom, mode);
      if (!slot) continue;
      allDates.add(slot.dateKey);
      const slotIndex = hourSlotIndex(slot);
      usedSlots.add(slotIndex);
      const intervalIndex = Math.floor(slot.minute / intervalMinutes);
      const intervalStart = intervalIndex * intervalMinutes;
      const intervalEnd = intervalStart + intervalMinutes;
      const intervalLabel = intervalStart.toString().padStart(2, '0') + '-' + intervalEnd.toString().padStart(2, '0');

      // X-key: for single day just interval label, for multi-day prefix with date
      // We'll decide the format after collecting all dates
      const compositeKey = `${slot.dateKey}|${intervalLabel}`;

      if (!buckets.has(compositeKey)) buckets.set(compositeKey, new Map());
      const slotMap = buckets.get(compositeKey)!;
      if (!slotMap.has(slotIndex)) slotMap.set(slotIndex, []);
      slotMap.get(slotIndex)!.push({ value: numericValue, weight });
    }

    const sortedDates = Array.from(allDates).sort();
    const isMultiDay = sortedDates.length > 1;

    // Build interval labels for X-axis
    const intervalLabels: string[] = [];
    for (let i = 0; i < intervalsPerHour; i++) {
      const start = (i * intervalMinutes).toString().padStart(2, '0');
      const end = ((i + 1) * intervalMinutes).toString().padStart(2, '0');
      intervalLabels.push(`${start}-${end}`);
    }

    // Build X-axis categories (ordered: date × interval)
    const xCategories: string[] = [];
    for (const date of sortedDates) {
      for (const interval of intervalLabels) {
        xCategories.push(isMultiDay ? `${date} ${interval}` : interval);
      }
    }

    // Build hour labels for Y-axis
    const slots = hourSlotIndices(usedSlots);
    const slotLabels = slots.map(hourSlotLabel);
    const yCategories = [...slotLabels].reverse();

    // Build heatmap data: for each x-category × hour slot, aggregate values
    const heatmapData: HeatmapDataItem[] = [];
    for (const date of sortedDates) {
      for (const interval of intervalLabels) {
        const compositeKey = `${date}|${interval}`;
        const xLabel = isMultiDay ? `${date} ${interval}` : interval;
        const slotMap = buckets.get(compositeKey);

        slots.forEach((slotIndex, i) => {
          const value = aggregateHeatmapEntries(slotMap?.get(slotIndex) ?? [], aggregation);
          heatmapData.push({ date: xLabel, hour: slotLabels[i], value, color: '' });
        });
      }
    }

    this.assignColors(heatmapData);
    this._heatmapData.set(heatmapData);
    this._xCategories.set(xCategories);
    this._yCategories.set(yCategories);
  }

  /**
   * Assigns colors to heatmap data items based on value range and color scheme.
   */
  private assignColors(data: HeatmapDataItem[]): void {
    // Threshold mode: absolute ok/warn/high bands around an expected target.
    // Falls back to gradient when no target can be resolved (so the widget never
    // renders blank just because no scope/target is configured).
    if ((this.config?.colorMode ?? 'gradient') === 'threshold') {
      const target = this.resolveThresholdTarget();
      if (target != null && target > 0) {
        for (const item of data) {
          item.color = item.value === null ? 'transparent' : this.getThresholdColor(item.value, target);
        }
        return;
      }
    }

    // Empty cells stay transparent and out of the min/max: 0 and null as before,
    // only null for `weightedAvg`, where 0 is a real mean (AB#7956).
    const scheme = this.config?.colorScheme ?? 'green';
    const filledValues = data.filter(d => !this.isEmptyCell(d.value)).map(d => d.value as number);
    if (filledValues.length === 0) {
      for (const item of data) item.color = 'transparent';
      return;
    }
    const min = Math.min(...filledValues);
    const max = Math.max(...filledValues);
    const ranges = COLOR_SCHEMES[scheme](min, max);
    for (const item of data) {
      item.color = this.isEmptyCell(item.value) ? 'transparent' : this.rangeColor(item.value as number, ranges);
    }
  }

  /**
   * Resolves the expected value per cell for `threshold` color mode. Uses the
   * explicit {@link HeatmapWidgetConfig.thresholdTarget} when set; otherwise
   * auto-derives it from the number of asset-scoped source rtIds (each scoped
   * source contributes one value per interval, so a "healthy" cell equals the
   * number of scoped sources — e.g. the EnergyMeasurements under a MeteringPoint).
   * Returns `null` when neither is available.
   */
  private resolveThresholdTarget(): number | null {
    const manual = this.config?.thresholdTarget;
    if (manual != null && manual > 0) return manual;
    const ds = this.config?.dataSource as PersistentQueryDataSource | undefined;
    const rtIds = this.stateService.resolveStreamDataRtIds(ds?.entitySelectorId);
    return rtIds && rtIds.length > 0 ? rtIds.length : null;
  }

  /**
   * Bands a value around the target: equal → green, below (incl. empty 0-cells)
   * → amber, above → red.
   */
  private getThresholdColor(value: number, target: number): string {
    if (value === target) return THRESHOLD_COLORS.ok;
    return value < target ? THRESHOLD_COLORS.warn : THRESHOLD_COLORS.high;
  }

  /** Delegates to {@link toInstant} so naive wire timestamps are pinned to UTC (AB#4818). */
  private parseDate(value: unknown): Date | null {
    if (!value) return null;
    return toInstant(value);
  }

  private convertFiltersToDto(filters?: WidgetFilterConfig[]): FieldFilterDto[] | undefined {
    const variables = this.stateService.getVariables();
    return this.variableService.convertToFieldFilterDto(filters, variables);
  }
}
