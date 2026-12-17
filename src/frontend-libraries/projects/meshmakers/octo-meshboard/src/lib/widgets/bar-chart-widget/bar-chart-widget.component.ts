import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, computed, effect, untracked, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BarChartWidgetConfig, BarChartSeries, ChartValueLabels, BarChartSeriesDefinition, BarChartType, LineChartQuerySeries, PersistentQueryDataSource, SeriesDashType, WidgetFilterConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { ChartsModule, SeriesStack } from '@progress/kendo-angular-charts';
import { QueryExecutorService, QueryResultRow, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { emptyQueryExecutionResult } from '../../utils/stream-data-scope';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { catchError, firstValueFrom } from 'rxjs';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { findCellForField, WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';
import { createWidgetTextResolver, injectMeshBoardFormatLocale, injectMeshBoardLanguage, WidgetTextResolver } from '../../utils/meshboard-language';
import { formatMeshBoardMessage, injectMeshBoardMessages } from '../../utils/meshboard-messages';
import { PagedReadIncompleteError, injectMmHostFormatLocale } from '@meshmakers/shared-ui';
import { isIsoDateTime, formatInstant } from '../../utils/meshboard-datetime';
import { injectChartTheme } from '../../utils/chart-theme';
import { chartAxisNumberLabel, chartIntegerDataLabel, chartValueAxisLabel, isKendoStack100 } from '../../utils/chart-locale-labels';
import { configuredValueLabel, resolveChartValueLabels, seriesLabelsByRawValue } from '../../utils/chart-value-labels';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import {
  composeChartSeries,
  DEFAULT_LINE_CHART_SERIES_HINTS_MESSAGES,
  LINE_CHART_SERIES_HINTS_I18N_AREA,
  isCompleteFormulaSeries,
  isCompleteQuerySeries,
  isSourceHintShown,
  LineChartSourceHint,
  LineChartSourceProblem,
  PRIMARY_SOURCE_KEY,
  querySeriesLabel
} from '../line-chart-widget/line-chart-multi-source';
import {
  alignOnCategories,
  CategorySeriesInput,
  CategorySourceInput,
  CategoryValue,
  primaryRowsToCategorySeries,
  queryRowsToCategorySeries,
  uniqueLabels
} from './bar-chart-multi-source';

/** One source of a multi-source bar chart (AB#7953): the primary query or a query series. */
interface BarChartSourceEntry {
  key: string;
  label: string;
  dataSource: PersistentQueryDataSource;
  primary: boolean;
  /** Query series only. */
  categoryField?: string;
  valueField?: string;
}

/**
 * Series data for the bar chart
 */
interface SeriesData {
  name: string;
  data: unknown[];
  color?: string;
  /** Multi-source path (AB#8046): drawn as a line over the bars. */
  asLine?: boolean;
  /** Multi-source path (AB#8046): line style of a line series. */
  dashType?: SeriesDashType;
  /** Multi-source path (AB#8046): the line uses the second value axis. */
  secondaryAxis?: boolean;
}

/** Name of the second value axis of a bar chart with a line on it (AB#8046). */
const SECONDARY_AXIS = 'secondary';

/**
 * Name of the main value axis (AB#8234). Every series names its axis explicitly: binding '' to an
 * unnamed main axis detaches the series from it (axis stays 0-1.2, bars drawn outside the plot).
 */
const PRIMARY_AXIS = 'primary';

/**
 * Mapping from our chart types to Kendo chart configuration
 */
interface KendoChartConfig {
  type: 'column' | 'bar';
  stack: boolean | SeriesStack;
}

/**
 * A 100% stack in the form Kendo draws as one: `{ type: '100%' }`. The plain string `'100%'` is a Kendo
 * stack *group* name and draws an ordinary absolute stack with a number axis (AB#11216).
 */
const STACK_100: SeriesStack = { type: '100%' };

const CHART_TYPE_MAPPING: Record<BarChartType, KendoChartConfig> = {
  column: { type: 'column', stack: false },
  bar: { type: 'bar', stack: false },
  stackedColumn: { type: 'column', stack: true },
  stackedBar: { type: 'bar', stack: true },
  stackedColumn100: { type: 'column', stack: STACK_100 },
  stackedBar100: { type: 'bar', stack: STACK_100 }
};

/** Translation area of the bar chart widget: keys `MM.OCTO_MESHBOARD.BAR_CHART_WIDGET.<member>`. */
export const BAR_CHART_WIDGET_I18N_AREA = 'BAR_CHART_WIDGET';
/** English defaults of the bar chart widget texts (mirrored in i18n/en.json). */
export const DEFAULT_BAR_CHART_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load data',
  loadFailedWithMessage: 'Failed to load data ({message})',
  primaryQuery: 'Primary query',
};

@Component({
  selector: 'mm-bar-chart-widget',
  standalone: true,
  imports: [
    CommonModule,
    ChartsModule,
    WidgetNotConfiguredComponent,
    WidgetLoadingComponent
  ],
  template: `
    <div class="bar-chart-widget" [class.loading]="isLoading()" [class.error]="error()">
      @if (isNotConfigured()) {
        <mm-widget-not-configured></mm-widget-not-configured>
      } @else if (isLoading()) {
        <mm-widget-loading />
      } @else if (error()) {
        <div class="error-message">
          <span>{{ error() }}</span>
        </div>
      } @else {
        @if (sourceHints().length > 0) {
          <ul class="source-hints" aria-live="polite">
            @for (hint of sourceHints(); track hint.text) {
              <li class="source-hint" [class.error]="hint.kind === 'error'" [class.warn]="hint.kind === 'dependency'">
                @if (hint.kind !== 'noData') {<span aria-hidden="true">⚠ </span>}{{ hint.text }}
              </li>
            }
          </ul>
        }
        <kendo-chart class="chart-container" [plotArea]="{ background: 'transparent', margin: plotAreaMargin() }">
          <kendo-chart-area [background]="'transparent'"></kendo-chart-area>
          <kendo-chart-category-axis>
            <kendo-chart-category-axis-item
              [categories]="categories()"
              [axisCrossingValue]="axisCrossingValues()"
              [line]="{ visible: false }"
              [majorGridLines]="{ visible: false }">
              <kendo-chart-category-axis-item-labels
                [rotation]="labelRotation()"
                [color]="chartTheme().muted"
                [content]="categoryLabelContent">
              </kendo-chart-category-axis-item-labels>
            </kendo-chart-category-axis-item>
          </kendo-chart-category-axis>

          <kendo-chart-value-axis>
            <kendo-chart-value-axis-item
              [name]="primaryAxisName"
              [line]="{ visible: false }"
              [labels]="valueAxisLabels()"
              [majorGridLines]="{ color: chartTheme().grid }">
            </kendo-chart-value-axis-item>
            @if (hasSecondaryAxis()) {
              <!-- Second value axis on the right for line series (AB#8046). -->
              <kendo-chart-value-axis-item
                [name]="secondaryAxisName"
                [line]="{ visible: false }"
                [labels]="secondaryValueAxisLabels()"
                [majorGridLines]="{ visible: false }">
              </kendo-chart-value-axis-item>
            }
          </kendo-chart-value-axis>

          <kendo-chart-series>
            @for (series of seriesData(); track series.name) {
              <kendo-chart-series-item
                [type]="series.asLine ? 'line' : kendoChartType()"
                [data]="series.data"
                [name]="series.name"
                [color]="series.color"
                [field]="hasColorThresholds() ? 'value' : ''"
                [colorField]="hasColorThresholds() && !series.asLine ? '_color' : ''"
                [border]="{ width: 0 }"
                [gap]="0.8"
                [axis]="onSecondaryAxis(series) ? secondaryAxisName : primaryAxisName"
                [dashType]="series.dashType ?? 'solid'"
                [missingValues]="'gap'"
                [markers]="{ visible: !!series.asLine }"
                [stack]="series.asLine ? false : stackConfig()">
                @if (config.showDataLabels) {
                  @if (dataLabelContent(); as labelContent) {
                    <!-- Host format locale: a callback per locale, not Kendo's IntlService (AB#11195). -->
                    <kendo-chart-series-item-labels
                      [visible]="true"
                      [color]="chartTheme().text"
                      [content]="labelContent">
                    </kendo-chart-series-item-labels>
                  } @else {
                    <kendo-chart-series-item-labels
                      [visible]="true"
                      [color]="chartTheme().text"
                      [format]="dataLabelFormat()">
                    </kendo-chart-series-item-labels>
                  }
                }
              </kendo-chart-series-item>
            }
          </kendo-chart-series>

          <kendo-chart-legend
            [visible]="config.showLegend !== false"
            [position]="config.legendPosition ?? 'right'"
            [labels]="{ color: chartTheme().text }">
          </kendo-chart-legend>

          @if (isMultiSource()) {
            <!-- Multi-source (AB#7953): one tooltip per category with every drawn series; no bar shows "–". -->
            <kendo-chart-tooltip [shared]="true">
              <ng-template kendoChartSharedTooltipTemplate let-category="category">
                <div class="chart-tooltip">
                  <strong>{{ category }}</strong>
                  @for (row of tooltipRows(category); track row.name) {
                    <br/>{{ row.name }}: {{ row.text }}
                  }
                </div>
              </ng-template>
            </kendo-chart-tooltip>
          } @else {
            <kendo-chart-tooltip>
              <ng-template kendoChartSeriesTooltipTemplate let-value="value" let-category="category" let-series="series">
                <div class="chart-tooltip">
                  <strong>{{ category }}</strong><br/>
                  {{ series.name }}: {{ formatValue(value) }}
                </div>
              </ng-template>
            </kendo-chart-tooltip>
          }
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

    .bar-chart-widget {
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

    .bar-chart-widget.loading,
    .bar-chart-widget.error {
      opacity: 0.7;
    }

    .error-message,
    .no-config-overlay {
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

    .no-config-overlay span {
      color: var(--kendo-color-subtle, #6c757d);
      font-style: italic;
    }

    .chart-container {
      width: 100%;
      height: 100%;
    }

    kendo-chart {
      width: 100%;
      height: 100%;
    }

    .chart-tooltip {
      padding: 4px 8px;
    }

    /* Per-source hints of a multi-source chart (AB#7953), same look as the line chart's. */
    .source-hints {
      position: absolute;
      top: 4px;
      left: 6px;
      z-index: 2;
      max-width: calc(100% - 12px);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.7rem;
      line-height: 1.4;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .source-hint {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .source-hint.error {
      color: var(--kendo-color-error, #dc3545);
    }

    .source-hint.warn {
      color: var(--kendo-color-warning, #b8860b);
    }
  `]
})
export class BarChartWidgetComponent implements DashboardWidget<BarChartWidgetConfig, SeriesData[]>, OnInit, OnChanges {
  private readonly queryExecutor = inject(QueryExecutorService);
  /** Text / grid colours of the current theme, re-resolved on a live theme switch (AB#5568). */
  protected readonly chartTheme = injectChartTheme();


  private static readonly SUPPORTED_ROW_TYPES: ReadonlySet<string> = new Set([
    'RtSimpleQueryRow',
    'RtAggregationQueryRow',
    'RtGroupingAggregationQueryRow',
    'StreamDataQueryRow'
  ]);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);

  @Input() config!: BarChartWidgetConfig;

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _categories = signal<string[]>([]);
  private readonly _seriesData = signal<SeriesData[]>([]);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_BAR_CHART_WIDGET_MESSAGES, string>>>(null);

  readonly isLoading = this._isLoading.asReadonly();

  private readonly hostLanguage: ReturnType<typeof injectMeshBoardLanguage>;
  /** Locale of dates and numbers: `MM_FORMAT_LOCALE`, else the host language (AB#11195). */
  private readonly formatLocale = injectMeshBoardFormatLocale();
  /**
   * The host's `MM_FORMAT_LOCALE` only (`null` without the token): chart labels format themselves
   * through it; without it they keep Kendo's earlier output (AB#11195).
   */
  private readonly hostFormatLocale = injectMmHostFormatLocale();
  private readonly texts: ReturnType<typeof injectMeshBoardMessages>;
  /** Texts of the bar chart itself (load errors, primary source name). */
  protected readonly widgetTexts: Signal<typeof DEFAULT_BAR_CHART_WIDGET_MESSAGES>;
  /** Hints and legend names of the multi-source series. */
  private readonly seriesHintTexts: Signal<typeof DEFAULT_LINE_CHART_SERIES_HINTS_MESSAGES>;
  private readonly widgetText: WidgetTextResolver;
  private loadGeneration = 0;

  constructor() {
    this.hostLanguage = injectMeshBoardLanguage();
    this.texts = injectMeshBoardMessages();
    this.widgetTexts = injectMeshBoardTexts(BAR_CHART_WIDGET_I18N_AREA, DEFAULT_BAR_CHART_WIDGET_MESSAGES);
    this.seriesHintTexts = injectMeshBoardTexts(LINE_CHART_SERIES_HINTS_I18N_AREA, DEFAULT_LINE_CHART_SERIES_HINTS_MESSAGES);
    this.widgetText = createWidgetTextResolver(this.hostLanguage);
    let firstLanguage = true;
    effect(() => {
      this.hostLanguage();
      this.formatLocale();
      if (firstLanguage) {
        firstLanguage = false;
        return;
      }
      untracked(() => this.loadData());
    });
  }

  private chartText(item: string, field: string, fallback: string, texts: unknown): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id})${item}`, field, fallback, texts);
  }

  /** `categoryLabels` with the per-language names resolved for the host language. */
  private categoryLabelMap() {
    return resolveChartValueLabels(this.config?.categoryLabels, (raw, texts) => this.chartText(` category "${raw}"`, 'categoryLabels', '', texts));
  }

  /** `seriesLabels` with the per-language names resolved for the host language. */
  private seriesLabelMap() {
    return resolveChartValueLabels(this.config?.seriesLabels, (raw, texts) => this.chartText(` series "${raw}"`, 'seriesLabels', '', texts));
  }

  /** Static `series` with each `name` in the host language (`names`, else `name`). */
  private localizedStaticSeries(): BarChartSeries[] {
    return (this.config?.series ?? []).map(s => {
      if (s.names === undefined) return s;
      const name = this.chartText(` series "${s.field}"`, 'names', s.name ?? '', s.names);
      return name === (s.name ?? '') ? s : { ...s, name };
    });
  }

  /** `additionalSeries` with each `label` in the host language (`labels`, else `label`). */
  private localizedAdditionalSeries(): BarChartSeriesDefinition[] {
    return (this.config?.additionalSeries ?? []).map(def => {
      const label = this.chartText(` series "${def.key}"`, 'labels', def.label ?? '', def.labels);
      return label === (def.label ?? '') ? def : { ...def, label };
    });
  }
  readonly categories = this._categories.asReadonly();
  readonly seriesData = this._seriesData.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.widgetTexts()));

  // Multi-source path (AB#7953): per-source hints and whether the last load went through it.
  private readonly _sourceHints = signal<LineChartSourceHint[]>([]);
  readonly sourceHints = this._sourceHints.asReadonly();
  private readonly _multiSource = signal(false);
  readonly isMultiSource = this._multiSource.asReadonly();

  readonly data = computed(() => this._seriesData());

  /** Name of the main value axis (template binding, AB#8234). */
  get primaryAxisName(): string { return PRIMARY_AXIS; }

  /** Name of the second value axis (template binding, AB#8046). */
  get secondaryAxisName(): string { return SECONDARY_AXIS; }

  /** A drawn line series uses the second value axis (AB#8046, AB#11216). */
  readonly hasSecondaryAxis = computed(() => this._seriesData().some(s => this.onSecondaryAxis(s)));

  /**
   * Whether a series is drawn on the second value axis: when it asks for it (AB#8046) and, on a 100% stack,
   * every line series regardless of its checkbox (AB#11216). The primary axis of a 100% stack runs 0-1 as
   * percent; Kendo merges each axis range from every series on it, so a line of absolute values there would
   * stretch the axis to the line's maximum (bars shrink to a sliver, labels read `40,000%`).
   */
  onSecondaryAxis(series: SeriesData): boolean {
    return !!series.secondaryAxis || (!!series.asLine && this.isStack100());
  }

  /** The chart type is a 100% stack; read from the `config` input on every call, not cached. */
  private isStack100(): boolean {
    return isKendoStack100(CHART_TYPE_MAPPING[this.config?.chartType ?? 'column']?.stack);
  }

  /**
   * Where the value axes cross the category axis: with a second axis it sits at the far end (right),
   * otherwise Kendo's default.
   */
  readonly axisCrossingValues = computed((): number[] | undefined =>
    this.hasSecondaryAxis() ? [0, Number.MAX_SAFE_INTEGER] : undefined);

  /**
   * Check if widget is not configured (needs data source setup).
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    const dataSource = this.config?.dataSource;
    if (!dataSource) return true;

    if (dataSource.type === 'persistentQuery') {
      const ds = dataSource as PersistentQueryDataSource;
      if (!ds.queryRtId || !this.config?.categoryField) return true;

      // Dynamic Series Mode: seriesGroupField + valueField
      if (this.config?.seriesGroupField && this.config?.valueField) {
        return false;
      }

      // Static Series Mode: series array with at least one entry
      return !(this.config?.series?.length > 0);
    }

    return true; // Unknown data source type
  }

  readonly kendoChartType = computed(() => {
    const chartType = this.config?.chartType ?? 'column';
    return CHART_TYPE_MAPPING[chartType]?.type ?? 'column';
  });

  readonly stackConfig = computed(() => {
    const chartType = this.config?.chartType ?? 'column';
    return CHART_TYPE_MAPPING[chartType]?.stack ?? false;
  });

  readonly labelRotation = computed(() => {
    // Rotate labels for column charts if many categories
    const isColumn = this.kendoChartType() === 'column';
    const categoryCount = this._categories().length;
    return isColumn && categoryCount > 5 ? -45 : 0;
  });

  /** Extra margin so long category axis labels are not clipped. */
  readonly plotAreaMargin = computed(() => {
    const isBar = this.kendoChartType() === 'bar';
    // Horizontal bar charts need more left margin for category labels on the Y-axis
    return isBar ? { top: 0, right: 0, bottom: 0, left: 10 } : { top: 0, right: 0, bottom: 0, left: 0 };
  });

  /** Truncates long category axis labels to prevent overflow. */
  categoryLabelContent = (e: { value: string }): string => {
    const maxLen = 18;
    return e.value.length > maxLen ? e.value.substring(0, maxLen) + '...' : e.value;
  };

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
      if (!ds.queryRtId || !this.config.categoryField) return false;

      // Dynamic Series Mode: seriesGroupField + valueField
      if (this.config.seriesGroupField && this.config.valueField) {
        return true;
      }

      // Static Series Mode: series array with at least one entry
      return !!(this.config.series?.length > 0);
    }

    return false;
  }

  /**
   * Checks if using dynamic series mode (seriesGroupField + valueField)
   */
  private isDynamicSeriesMode(): boolean {
    return !!(this.config.seriesGroupField && this.config.valueField);
  }

  /** Whether the chart reads series from more than its primary query or has formula series (AB#7953). */
  hasAdditionalSeries(): boolean {
    return (this.config?.additionalSeries ?? []).some(s => this.isLoadableQuerySeries(s) || isCompleteFormulaSeries(s));
  }

  private isLoadableQuerySeries(s: unknown): s is LineChartQuerySeries {
    return isCompleteQuerySeries(s as LineChartQuerySeries) && !!(s as LineChartQuerySeries).categoryField;
  }

  /**
   * Shared tooltip rows of the multi-source path (AB#7953): one row per drawn series for the
   * hovered category; no bar (null) shows "–".
   */
  tooltipRows(category: string): { name: string; text: string }[] {
    const index = this._categories().indexOf(category);
    if (index < 0) return [];
    return this._seriesData().map(s => {
      const raw = s.data[index];
      const value = raw !== null && typeof raw === 'object' ? (raw as { value: number | null }).value : raw as number | null | undefined;
      return { name: s.name, text: value === null || value === undefined ? '–' : this.formatValue(value) };
    });
  }

  formatValue(value: number): string {
    return value.toLocaleString(this.formatLocale() ?? WIDGET_NUMBER_LOCALE, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  private async loadData(): Promise<void> {
    // Skip loading if widget is not configured - isNotConfigured() handles the display
    if (this.isNotConfigured()) {
      return;
    }
    const generation = ++this.loadGeneration;

    if (this.hasAdditionalSeries()) {
      await this.loadMultiSource(generation);
      return;
    }
    this._multiSource.set(false);
    this._sourceHints.set([]);

    // Note: isNotConfigured() check ensures dataSource and queryRtId are set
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
      // the empty chart without querying the persisted (unscoped) scope.
      const scope = this.stateService.resolveStreamDataScope(queryDataSource.entitySelectorId, queryDataSource.queryFamily, queryDataSource.ignoreTimeFilter);
      if (scope.kind === 'pending') {
        return;
      }
      const streamDataArgs = this.buildStreamDataArgs();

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
              console.error('Error loading Bar Chart data:', err);
              throw err;
            })
          )
        );
      if (generation !== this.loadGeneration) {
        return;
      }

      const filteredRows = result.rows.filter(row =>
        BarChartWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? '')
      );

      if (this.isDynamicSeriesMode()) {
        this.processDynamicSeriesData(filteredRows);
      } else {
        this.processStaticSeriesData(filteredRows);
      }

      this._isLoading.set(false);

    } catch (err) {
      if (generation !== this.loadGeneration) {
        return;
      }
      console.error('Error loading Bar Chart data:', err);
      this._error.set({ text: 'loadFailed' });
      this._isLoading.set(false);
    }
  }

  /**
   * Multi-source load (AB#7953): the primary query plus every complete query series, each with its
   * own scope and time-filter opt-out, matched per category value.
   *
   * 1. Scope per source: any `pending` → stay loading, no query; `empty` → no series for that
   *    source and a "No data for <source>" hint.
   * 2. All sources load in parallel; a failing source gives an error hint, the others render.
   * 3. `valueScale` is applied to every source value, then {@link alignOnCategories} builds the
   *    union of categories (chronological when all are date-times); a category a source lacks is
   *    no bar for its series.
   * 4. `composeChartSeries` (shared with the line chart) evaluates formula series per category,
   *    drops hidden series and adds "depends on <source>, which failed" hints.
   */
  private async loadMultiSource(generation: number): Promise<void> {
    const primaryDs = this.config.dataSource as PersistentQueryDataSource;
    const sources: BarChartSourceEntry[] = [
      { key: PRIMARY_SOURCE_KEY, label: primaryDs.queryName?.trim() || this.widgetTexts().primaryQuery, dataSource: primaryDs, primary: true },
      ...this.localizedAdditionalSeries()
        .filter((s): s is LineChartQuerySeries => this.isLoadableQuerySeries(s))
        .map(def => ({
          key: def.key,
          label: querySeriesLabel(def),
          dataSource: def.dataSource,
          primary: false,
          categoryField: def.categoryField,
          valueField: def.valueField
        }))
    ];

    this._isLoading.set(true);
    this._error.set(null);
    this._multiSource.set(true);

    const scopes = sources.map(s =>
      this.stateService.resolveStreamDataScope(s.dataSource.entitySelectorId, s.dataSource.queryFamily, s.dataSource.ignoreTimeFilter));
    if (scopes.some(s => s.kind === 'pending')) {
      return;
    }

    try {
      const hints: LineChartSourceHint[] = [];
      const problems = new Map<string, { label: string; problem: LineChartSourceProblem }>();
      const definitions = this.localizedAdditionalSeries();
      // Hidden sources and zero-filled empty sources give no chart-level hint (AB#8046).
      const pushHint = (sourceKey: string, hint: LineChartSourceHint): void => {
        if (isSourceHintShown(sourceKey, hint.kind, definitions, this.config.primarySeries)) hints.push(hint);
      };
      const noData = (source: BarChartSourceEntry): void => {
        pushHint(source.key, { kind: 'noData', sourceLabel: source.label, text: this.noDataText(source.label) });
        problems.set(source.key, { label: source.label, problem: 'noData' });
      };

      const active: { source: BarChartSourceEntry; rtIds?: string[] }[] = [];
      sources.forEach((source, i) => {
        const scope = scopes[i];
        if (scope.kind === 'empty') noData(source);
        else active.push({ source, rtIds: scope.kind === 'scoped' ? scope.rtIds : undefined });
      });

      const fetched = await Promise.allSettled(active.map(a => this.fetchSourceRows(a.source, a.rtIds)));
      if (generation !== this.loadGeneration) {
        return;
      }

      const valueScale = this.config.valueScale ?? 1;
      const categorySources: CategorySourceInput[] = [];
      fetched.forEach((f, i) => {
        const source = active[i].source;
        if (f.status === 'rejected') {
          console.error(`Error loading Bar Chart source "${source.label}":`, f.reason);
          pushHint(source.key, { kind: 'error', sourceLabel: source.label, text: `${source.label}: ${this.errorMessage(f.reason)}` });
          problems.set(source.key, { label: source.label, problem: 'error' });
          return;
        }
        const converted = source.primary
          ? this.withSeriesLabels(primaryRowsToCategorySeries(f.value, { ...this.config, series: this.localizedStaticSeries() }, valueScale))
          : (r => ({ categories: r.categories, series: [r.series] }))(
            queryRowsToCategorySeries(f.value, source.label, source.categoryField as string, source.valueField as string, valueScale));
        if (converted.categories.length === 0 || converted.series.length === 0) {
          noData(source);
          return;
        }
        categorySources.push({ sourceKey: source.key, sourceLabel: source.label, ...converted });
      });

      const aligned = alignOnCategories(categorySources);
      const composed = composeChartSeries({
        gridSeries: aligned.series,
        length: aligned.categories.length,
        definitions,
        primary: this.config.primarySeries,
        stackedChart: false,
        sourceProblems: problems,
        evaluator: this.expressionEvaluator,
        instants: aligned.categories.map(c => c.instant),
        // A horizontal bar chart cannot mix lines: `asLine` applies to column types only.
        barChart: this.kendoChartType() === 'column',
        texts: this.seriesHintTexts()
      });
      hints.push(...composed.hints);

      this._categories.set(this.categoryLabels(aligned.categories));
      this._seriesData.set(composed.series.map(s => ({
        name: s.name,
        data: this.hasColorThresholds() ? this.applyColorThresholds(s.data) : s.data,
        color: s.color,
        ...(s.asLine && { asLine: true }),
        ...(s.dashType && { dashType: s.dashType }),
        ...(s.secondaryAxis && { secondaryAxis: true })
      })));
      this._sourceHints.set(hints);
      this._isLoading.set(false);
    } catch (err) {
      console.error('Error loading Bar Chart data:', err);
      this._error.set({ text: 'loadFailed' });
      this._sourceHints.set([]);
      this._isLoading.set(false);
    }
  }

  /** Rows of one source of the multi-source path; widget filters apply to the primary query only. */
  private async fetchSourceRows(source: BarChartSourceEntry, scopeRtIds: string[] | undefined): Promise<QueryResultRow[]> {
    const ds = source.dataSource;
    const chartShift = (this.config.dataSource as PersistentQueryDataSource).timeShift;
    const timeArgs = this.stateService.resolveStreamDataTimeArgs(ds.ignoreTimeFilter, chartShift);
    const rtIds = this.stateService.resolveStreamDataRtIds(ds.entitySelectorId);
    const streamDataArgs: StreamDataExecutionArgs | undefined = timeArgs || rtIds ? { ...timeArgs, rtIds } : undefined;
    const result = await firstValueFrom(this.queryExecutor.execute(ds.queryFamily, ds.queryRtId, {
      fieldFilter: source.primary ? this.convertFiltersToDto(this.config.filters) ?? undefined : undefined,
      streamDataArgs,
      scopeRtIds
    }));
    return result.rows.filter(row => BarChartWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? ''));
  }

  /**
   * Category labels of the multi-source path: date-times as dates when every category is a
   * different day (daily bars), else date and time as the single-query chart shows them; other
   * values as text. Repeated labels get " (2)" so every category keeps its slot.
   */
  private categoryLabels(categories: readonly CategoryValue[]): string[] {
    const mode = this.stateService.timeZoneMode();
    const allInstants = categories.length > 0 && categories.every(c => c.instant !== null);
    const dayOf = (c: CategoryValue): string =>
      formatInstant(new Date(c.instant as number), mode, { day: '2-digit', month: '2-digit', year: 'numeric' }, this.formatLocale()) ?? '';
    const byDay = allInstants && new Set(categories.map(dayOf)).size === categories.length;
    const categoryLabels = this.categoryLabelMap();
    return uniqueLabels(categories.map(c => {
      const configured = configuredValueLabel(categoryLabels, String(c.raw ?? ''));
      if (configured !== undefined) return configured;
      if (byDay) return dayOf(c);
      if (c.instant !== null) {
        return formatInstant(new Date(c.instant), mode, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }, this.formatLocale()) ?? String(c.raw);
      }
      return String(c.raw ?? '');
    }));
  }

  /**
   * Dynamic series of the primary query shown under their `seriesLabels` names; the series of a
   * static value-field list keep their configured names.
   */
  private withSeriesLabels(converted: { categories: CategoryValue[]; series: CategorySeriesInput[] }): { categories: CategoryValue[]; series: CategorySeriesInput[] } {
    if (!this.isDynamicSeriesMode()) {
      return converted;
    }
    const names = seriesLabelsByRawValue(converted.series.map(s => s.name), this.seriesLabelMap());
    return { ...converted, series: converted.series.map(s => ({ ...s, name: names.get(s.name) ?? s.name })) };
  }

  /** Short message of a failed source for its hint. */
  private errorMessage(reason: unknown): string {
    // An incomplete paged read carries an English developer diagnostic: only the translated text (AB#6082 M8b).
    const message = reason instanceof PagedReadIncompleteError ? '' : reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
    const texts = this.widgetTexts();
    return message ? formatMeshBoardMessage(texts.loadFailedWithMessage, { message }) : texts.loadFailed;
  }

  private buildStreamDataArgs(): StreamDataExecutionArgs | undefined {
    const ds = this.config.dataSource as PersistentQueryDataSource;
    const timeArgs = this.stateService.resolveStreamDataTimeArgs(ds.ignoreTimeFilter, ds.timeShift);
    const rtIds = this.stateService.resolveStreamDataRtIds(ds.entitySelectorId);
    if (!timeArgs && !rtIds) {
      return undefined;
    }
    return { ...timeArgs, rtIds };
  }

  /**
   * Processes data in Static Series Mode.
   * Each series in config.series corresponds to a separate numeric field.
   */
  private processStaticSeriesData(filteredRows: QueryResultRow[]): void {
    const categories: string[] = [];
    const seriesMap = new Map<string, (number | null)[]>();
    const categoryLabels = this.categoryLabelMap();

    // Initialize series map from config
    for (const seriesConfig of (this.config.series ?? [])) {
      seriesMap.set(seriesConfig.field, []);
    }

    for (const row of filteredRows) {
      // Exact match wins over the loose aggregation-suffix fallback so a group-by
      // category is not overwritten by an aggregation cell over the same attribute
      // (e.g. `state` vs `state_count`) — AB#4293.
      const categoryCell = findCellForField(row.cells, this.config.categoryField);
      const categoryValue = categoryCell ? this.categoryText(categoryCell.value, categoryLabels) : '';

      const rowValues = new Map<string, number | null>();
      for (const seriesConfig of (this.config.series ?? [])) {
        const seriesCell = findCellForField(row.cells, seriesConfig.field);
        if (seriesCell) {
          rowValues.set(seriesConfig.field, BarChartWidgetComponent.toBarValue(seriesCell.value));
        }
      }

      if (categoryValue !== '') {
        categories.push(categoryValue);

        // Add values for each series
        for (const seriesConfig of (this.config.series ?? [])) {
          // A null cell (no data, e.g. an Integral over an empty day) stays null: no bar
          // instead of a 0 bar (AB#7975). A missing cell is still 0.
          const value = rowValues.has(seriesConfig.field) ? rowValues.get(seriesConfig.field)! : 0;
          seriesMap.get(seriesConfig.field)?.push(value);
        }
      }
    }

    // Convert to series data array
    const seriesData: SeriesData[] = (this.config.series ?? []).map(seriesConfig => {
      const rawData = seriesMap.get(seriesConfig.field) ?? [];
      return {
        name: this.chartText(` series "${seriesConfig.field}"`, 'names', seriesConfig.name ?? '', seriesConfig.names) || seriesConfig.field,
        data: this.hasColorThresholds() ? this.applyColorThresholds(rawData) : rawData,
        color: seriesConfig.color
      };
    });

    this._categories.set(categories);
    this._seriesData.set(seriesData);
  }

  /**
   * Processes data in Dynamic Series Mode.
   * Series are created dynamically from unique values of seriesGroupField.
   * Each row represents a combination of category + series group + value.
   *
   * Example data structure:
   * - Row 1: { legalEntityType: 'Company', billingType: 'Credit', quantity: 261721 }
   * - Row 2: { legalEntityType: 'Company', billingType: 'Debit', quantity: 65263 }
   * - ...
   *
   * Results in:
   * - Categories: ['Company', 'LegalPerson', 'LocalAuthority', 'NaturalPerson']
   * - Series 'Credit': [261721, 70343, 23140, 189794]
   * - Series 'Debit': [65263, 60153, 159636, 108225]
   */
  private processDynamicSeriesData(filteredRows: QueryResultRow[]): void {
    const categoryField = this.config.categoryField;
    const seriesGroupField = this.config.seriesGroupField!;
    const valueField = this.config.valueField!;

    // Build a map: category -> seriesGroup -> value
    const dataMap = new Map<string, Map<string, number | null>>();
    const allCategories = new Set<string>();
    const allSeriesGroups = new Set<string>();
    // Maps stay keyed by the formatted raw category; only a configured name replaces it at the end.
    const categoryNames = new Map<string, string>();
    const categoryLabels = this.categoryLabelMap();

    for (const row of filteredRows) {
      // Exact match wins over the loose aggregation-suffix fallback (AB#4293).
      const categoryCell = findCellForField(row.cells, categoryField);
      const seriesGroupCell = findCellForField(row.cells, seriesGroupField);
      const valueCell = findCellForField(row.cells, valueField);

      const categoryValue = categoryCell ? this.formatCategoryValue(categoryCell.value) : '';
      const seriesGroupValue = seriesGroupCell ? String(seriesGroupCell.value ?? '') : '';
      const numericValue = valueCell ? BarChartWidgetComponent.toBarValue(valueCell.value) : 0;

      if (categoryValue && seriesGroupValue) {
        allCategories.add(categoryValue);
        allSeriesGroups.add(seriesGroupValue);
        const configured = configuredValueLabel(categoryLabels, String(categoryCell?.value ?? ''));
        if (configured !== undefined && !categoryNames.has(categoryValue)) {
          categoryNames.set(categoryValue, configured);
        }

        if (!dataMap.has(categoryValue)) {
          dataMap.set(categoryValue, new Map());
        }
        dataMap.get(categoryValue)!.set(seriesGroupValue, numericValue);
      }
    }

    // Convert to arrays (maintain insertion order)
    const categories = Array.from(allCategories);
    const seriesGroups = Array.from(allSeriesGroups);

    // Build series data
    const valueScale = this.config?.valueScale ?? 1;
    const seriesNames = seriesLabelsByRawValue(seriesGroups, this.seriesLabelMap());
    const seriesData: SeriesData[] = seriesGroups.map(seriesGroup => {
      const rawData = categories.map(category => {
        const cell = dataMap.get(category);
        // Missing combination → 0; a null cell (no data, AB#7975) → no bar.
        if (!cell?.has(seriesGroup)) return 0;
        const value = cell.get(seriesGroup)!;
        return value === null ? null : value * valueScale;
      });

      return {
        name: seriesNames.get(seriesGroup) ?? seriesGroup,
        data: this.hasColorThresholds() ? this.applyColorThresholds(rawData) : rawData
      };
    });

    this._categories.set(categories.map(category => categoryNames.get(category) ?? category));
    this._seriesData.set(seriesData);
  }

  /**
   * Sanitizes field names for comparison.
   * Replaces dots with underscores (same as table widget).
   */
  readonly dataLabelFormat = computed(() => {
    const suffix = this.chartText('', 'dataLabelSuffixes', this.config?.dataLabelSuffix ?? '', this.config?.dataLabelSuffixes);
    return `{0:n0}${suffix}`;
  });

  /**
   * Data label callback in the host format locale, with the meaning of {@link dataLabelFormat}
   * (integer, grouped, suffix). Kendo's `{0:n0}` formats through its shared `IntlService`, which does
   * not follow `MM_FORMAT_LOCALE` (see `utils/chart-locale-labels.ts`). A new callback per locale, so
   * a live switch redraws the labels; `undefined` without the token keeps the Kendo format (AB#11195).
   */
  readonly dataLabelContent = computed(() => {
    const locale = this.hostFormatLocale();
    if (!locale) return undefined;
    const suffix = this.chartText('', 'dataLabelSuffixes', this.config?.dataLabelSuffix ?? '', this.config?.dataLabelSuffixes);
    return chartIntegerDataLabel(locale, suffix);
  });

  /**
   * Value axis label options: the theme colour and, with a host `MM_FORMAT_LOCALE`, a callback that
   * groups the number in that locale (`500 000` / `500,000`), new per locale; without the token
   * Kendo's default (ungrouped) labels as before (AB#11195). The callback keeps the meaning of
   * Kendo's default for the stack (`chartValueAxisLabel`): `P0` on every value axis of a stack Kendo
   * draws as 100% (a `content` callback overrides that format), else the number. The `*100` chart types
   * pass `{ type: '100%' }` (AB#11216), so their main axis shows the share (`20 %` de-AT, `20%` en-US).
   * The data labels and tooltips show the raw value in every mode, also on a 100% stack (the axis shows
   * the share, the label the amount), as `{0:n0}` does.
   */
  readonly valueAxisLabels = computed(() => {
    const color = this.chartTheme().muted;
    const locale = this.hostFormatLocale();
    return locale ? { color, content: chartValueAxisLabel(locale, this.stackConfig()) } : { color };
  });

  /**
   * Labels of the second value axis, which carries only line series (never stacked, AB#8046): always the
   * number. On a 100% stack Kendo would format every value axis as `P0` (`50000` → `5,000,000%`), so the
   * axis gets the number callback with a host locale and Kendo's plain `{0}` format without one (AB#11216).
   */
  readonly secondaryValueAxisLabels = computed(() => {
    const color = this.chartTheme().muted;
    const locale = this.hostFormatLocale();
    if (locale) return { color, content: chartAxisNumberLabel(locale) };
    return isKendoStack100(this.stackConfig()) ? { color, format: '{0}' } : { color };
  });

  hasColorThresholds(): boolean {
    return (this.config?.colorThresholds?.length ?? 0) > 0;
  }

  private applyColorThresholds(data: (number | null)[]): unknown[] {
    const thresholds = this.config.colorThresholds ?? [];
    const defaultColor = this.config.defaultBarColor ?? '#6b7280';
    return data.map(val => val === null ? { value: null } : ({
      value: val,
      _color: this.getColorForValue(val, thresholds, defaultColor)
    }));
  }

  /**
   * Bar value of a cell: a number, `null` for a null cell ("no data" — Kendo draws no
   * bar, AB#7975), and 0 for text that is not a number.
   */
  private static toBarValue(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    const numValue = typeof value === 'number' ? value : parseFloat(String(value));
    return isNaN(numValue) ? 0 : numValue;
  }

  private getColorForValue(val: number, thresholds: { value: number; color: string }[], defaultColor: string): string {
    for (const t of thresholds) {
      if (val <= t.value) return t.color;
    }
    return defaultColor;
  }

  /** Axis text of a category: its `categoryLabels` name (looked up by the raw value), else the formatted value. */
  private categoryText(value: unknown, categoryLabels: ChartValueLabels | undefined): string {
    return configuredValueLabel(categoryLabels, String(value ?? '')) ?? this.formatCategoryValue(value);
  }

  private noDataText(source: string): string {
    return formatMeshBoardMessage(this.texts().noDataForSource, { source });
  }

  private formatCategoryValue(value: unknown): string {
    // ISO-8601 date-time values are formatted on the board's timezone basis;
    // everything else passes through as a string.
    if (isIsoDateTime(value)) {
      const formatted = formatInstant(value, this.stateService.timeZoneMode(), {
        day: '2-digit', month: '2-digit',
        hour: '2-digit', minute: '2-digit'
      }, this.formatLocale());
      if (formatted !== null) {
        return formatted;
      }
    }
    return String(value ?? '');
  }

  /**
   * Converts widget filter configuration to GraphQL FieldFilterDto format.
   * Resolves MeshBoard variables in filter values before conversion.
   */
  private convertFiltersToDto(filters?: WidgetFilterConfig[]): FieldFilterDto[] | undefined {
    const variables = this.stateService.getVariables();
    return this.variableService.convertToFieldFilterDto(filters, variables);
  }
}
