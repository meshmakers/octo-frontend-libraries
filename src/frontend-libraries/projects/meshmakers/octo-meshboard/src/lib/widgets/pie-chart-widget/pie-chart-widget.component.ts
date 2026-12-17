import { Component, Input, OnInit, OnChanges, OnDestroy, AfterViewInit, SimpleChanges, inject, signal, computed, ChangeDetectionStrategy, ElementRef, NgZone, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChartValueLabels, PieChartWidgetConfig, PersistentQueryDataSource, ConstructionKitQueryDataSource, WidgetFilterConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { ChartsModule } from '@progress/kendo-angular-charts';
import { QueryExecutorService, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { catchError, firstValueFrom } from 'rxjs';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { findCellForField, matchesAttributePath, WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';
import { createWidgetTextResolver, injectMeshBoardFormatLocale, injectMeshBoardLanguage, WidgetTextResolver } from '../../utils/meshboard-language';
import { categoryStatus, chartSeriesColors, humanizeCategory, resolveChartColor, responsiveLegendPosition, sameChartItems, statusColor } from '../../utils/chart-categories';
import { injectChartTheme } from '../../utils/chart-theme';
import { MESHBOARD_LABEL_RESOLVER, resolveMeshBoardLabel } from '../../utils/meshboard-labels';
import { configuredValueLabel, resolveChartValueLabels } from '../../utils/chart-value-labels';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the pie chart widget: keys `MM.OCTO_MESHBOARD.PIE_CHART_WIDGET.<member>`. */
export const PIE_CHART_WIDGET_I18N_AREA = 'PIE_CHART_WIDGET';
/** English defaults of the pie chart widget texts (mirrored in i18n/en.json). */
export const DEFAULT_PIE_CHART_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load data',
  unsupportedDataSource: "Data source type '{type}' is not supported",
  fieldsNotFound: 'Configured fields not found in query result',
};

type PieChartTextKey = Extract<keyof typeof DEFAULT_PIE_CHART_WIDGET_MESSAGES, string>;
/** A load error: a text member, optionally with placeholder values, or a server message. */
type PieChartError = WidgetErrorState<PieChartTextKey> | { text: PieChartTextKey; values: Record<string, string> };

/**
 * Data item for the pie chart
 */
interface ChartDataItem {
  category: string;
  value: number;
  /**
   * Slice colour: the configured category colour, else the status colour of a well-known state
   * category (`RESOLVE_FAILED` → error), else the theme palette colour of its position (AB#5622).
   */
  color?: string;
  /**
   * The raw category value (the original identifier, e.g. `DEPLOYED`) when the shown `category` is a
   * label of it; the series tooltip names it next to the label (AB#6168).
   */
  id?: string;
}

/** Series label options of the pie / donut (one object per config, AB#5568). */
interface PieChartLabelSettings {
  visible: boolean;
  content: (e: { category: string; value: number; percentage?: number }) => string;
  position?: 'insideEnd' | 'outsideEnd';
}

/** Kendo label position per configured {@link PieChartWidgetConfig.labelPosition}. */
const KENDO_LABEL_POSITION: Record<'inside' | 'outside', 'insideEnd' | 'outsideEnd'> = { inside: 'insideEnd', outside: 'outsideEnd' };

/** Plot area options of the pie / donut (stable references, AB#5568). */
export interface PieChartPlotArea {
  background: string;
  margin: { top: number; right: number; bottom: number; left: number };
}

const PLOT_AREA_WITH_LABELS: PieChartPlotArea = Object.freeze({ background: 'transparent', margin: Object.freeze({ top: 30, right: 30, bottom: 30, left: 30 }) });
const PLOT_AREA_WITHOUT_LABELS: PieChartPlotArea = Object.freeze({ background: 'transparent', margin: Object.freeze({ top: 4, right: 4, bottom: 4, left: 4 }) });

@Component({
  selector: 'mm-pie-chart-widget',
  standalone: true,
  imports: [
    CommonModule,
    ChartsModule,
    WidgetNotConfiguredComponent,
    WidgetLoadingComponent
  ],
  template: `
    <div class="pie-chart-widget" [class.loading]="isLoading()" [class.error]="error()">
      @if (isNotConfigured()) {
        <mm-widget-not-configured></mm-widget-not-configured>
      } @else if (isLoading()) {
        <mm-widget-loading />
      } @else if (error()) {
        <div class="error-message">
          <span>{{ error() }}</span>
        </div>
      } @else {
        <kendo-chart class="chart-container" [plotArea]="plotArea()">
          <kendo-chart-area [background]="'transparent'"></kendo-chart-area>
          <kendo-chart-series>
            <!-- Connector lines only bound when outside labels are configured (AB#5622); otherwise the Kendo default stays untouched. -->
            @if (connectors(); as labelConnectors) {
              <kendo-chart-series-item
                [type]="config.chartType"
                [data]="chartData()"
                field="value"
                categoryField="category"
                colorField="color"
                [labels]="labelSettings()"
                [connectors]="labelConnectors">
              </kendo-chart-series-item>
            } @else {
              <kendo-chart-series-item
                [type]="config.chartType"
                [data]="chartData()"
                field="value"
                categoryField="category"
                colorField="color"
                [labels]="labelSettings()">
              </kendo-chart-series-item>
            }
          </kendo-chart-series>
          <kendo-chart-legend
            [visible]="config.showLegend !== false"
            [position]="legendPosition()"
            [labels]="{ font: '12px sans-serif', color: chartTheme().text }">
          </kendo-chart-legend>
          <kendo-chart-tooltip>
            <ng-template kendoChartSeriesTooltipTemplate let-value="value" let-category="category" let-dataItem="dataItem">
              <div class="chart-tooltip">
                <strong>{{ category }}</strong>@if (dataItem?.id) {<span class="chart-tooltip__id"> ({{ dataItem.id }})</span>}: {{ formatValue(value) }}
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

    .pie-chart-widget {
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

    .pie-chart-widget.loading,
    .pie-chart-widget.error {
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
  `]
})
export class PieChartWidgetComponent implements DashboardWidget<PieChartWidgetConfig, ChartDataItem[]>, OnInit, OnChanges, AfterViewInit, OnDestroy {
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly elementRef = inject(ElementRef);
  private readonly ngZone = inject(NgZone);
  private resizeObserver?: ResizeObserver;
  /** Measured widget width (0 until measured). */
  private readonly width = signal(0);

  private static readonly SUPPORTED_ROW_TYPES: ReadonlySet<string> = new Set([
    'RtSimpleQueryRow',
    'RtAggregationQueryRow',
    'RtGroupingAggregationQueryRow',
    'StreamDataQueryRow'
  ]);
  private readonly dataService = inject(MeshBoardDataService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);
  /** Host translation of category names (`MESHBOARD_LABEL_RESOLVER`, AB#5622): slices, legend and tooltips. */
  private readonly labelResolver = inject(MESHBOARD_LABEL_RESOLVER, { optional: true });

  @Input() config!: PieChartWidgetConfig;

  // Widget state signals
  private readonly _isLoading = signal(false);
  /** Raw categories and values as loaded; labels and status colours are derived in `chartData`. */
  private readonly _rawData = signal<{ category: string; value: number }[]>([]);
  /**
   * Text colours of the current theme; changes only on a real theme switch, so status colours,
   * legend and labels are resolved again then (Kendo keeps the load-time theme otherwise).
   */
  protected readonly chartTheme = injectChartTheme();
  private readonly _error = signal<PieChartError>(null);

  readonly isLoading = this._isLoading.asReadonly();

  private readonly hostLanguage: ReturnType<typeof injectMeshBoardLanguage>;
  /** Locale of dates and numbers: `MM_FORMAT_LOCALE`, else the host language (AB#11195). */
  private readonly formatLocale = injectMeshBoardFormatLocale();
  private readonly widgetText: WidgetTextResolver;
  protected readonly texts: Signal<typeof DEFAULT_PIE_CHART_WIDGET_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(PIE_CHART_WIDGET_I18N_AREA, DEFAULT_PIE_CHART_WIDGET_MESSAGES);
    this.hostLanguage = injectMeshBoardLanguage();
    this.widgetText = createWidgetTextResolver(this.hostLanguage);
  }
  /** Keeps its reference while categories, values and colours are unchanged (AB#5568). */
  readonly chartData = computed<ChartDataItem[]>(() => {
    this.chartTheme();
    const palette = chartSeriesColors();
    const categoryLabels = this.resolvedCategoryLabels();
    return this._rawData().map((item, index) => this.toItem(item.category, item.value, index, palette, categoryLabels));
  }, { equal: sameChartItems });
  /** The load error in the current language. */
  readonly error = computed(() => {
    const state = this._error();
    const text = widgetErrorText(state, this.texts());
    return text !== null && state !== null && typeof state === 'object' && 'values' in state
      ? formatMeshBoardMessage(text, state.values) : text;
  });

  readonly data = computed(() => this.chartData());

  /**
   * Check if widget is not configured (needs data source setup).
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    const dataSource = this.config?.dataSource;
    if (!dataSource) return true;

    if (dataSource.type === 'persistentQuery') {
      const ds = dataSource as PersistentQueryDataSource;
      return !ds.queryRtId || !this.config?.categoryField || !this.config?.valueField;
    }

    if (dataSource.type === 'constructionKitQuery') {
      const ds = dataSource as ConstructionKitQueryDataSource;
      return !ds.queryTarget;
    }

    return true; // Unknown data source type
  }

  /**
   * Plot area: extra margin so outsideEnd labels are not clipped by the SVG boundary — only while
   * labels are shown; without labels it would shrink the pie for nothing. Returns one of two
   * constant objects: a new object per change detection made Kendo redraw (and re-animate) the
   * chart on every hover (AB#5568).
   */
  plotArea(): PieChartPlotArea {
    const outsideLabels = this.config?.showLabels === true && this.config?.labelPosition !== 'inside' && this.config?.labelPosition !== 'none';
    return outsideLabels ? PLOT_AREA_WITH_LABELS : PLOT_AREA_WITHOUT_LABELS;
  }

  /** Margin of the plot area (see `plotArea`). */
  plotAreaMargin(): PieChartPlotArea['margin'] {
    return this.plotArea().margin;
  }

  /**
   * A legend beside a narrow widget (cockpit tiles are ~300 px wide) leaves the pie a dot; it moves
   * below the chart there. Method, not computed: `config` is a plain @Input.
   */
  legendPosition(): 'top' | 'bottom' | 'left' | 'right' {
    return responsiveLegendPosition(this.config?.legendPosition, this.width());
  }

  ngAfterViewInit(): void {
    const host = this.elementRef.nativeElement as HTMLElement;
    this.width.set(host.clientWidth ?? 0);
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(entries => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0);
      if (width !== this.width()) {
        this.ngZone.run(() => this.width.set(width));
      }
    });
    this.resizeObserver.observe(host);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  /** `categoryLabels` with the per-language names resolved for the host language. */
  private resolvedCategoryLabels(): ChartValueLabels | undefined {
    return resolveChartValueLabels(this.config?.categoryLabels, (raw, texts) =>
      this.widgetText(`widget "${this.config?.title}" (${this.config?.id}) category "${raw}"`, 'categoryLabels', '', texts));
  }

  /**
   * Label and colour for a raw category value (exposed for tests). The label is the `categoryLabels`
   * entry of the widget config (AB#7235), else the host resolver's text (AB#5622), else the
   * humanized category. The colour still follows the raw value (and, as before, the resolver text).
   */
  toItem(
    rawCategory: string, value: number, index = 0, palette: readonly string[] = chartSeriesColors(),
    categoryLabels: ChartValueLabels | undefined = this.resolvedCategoryLabels()
  ): ChartDataItem {
    const hostLabel = this.categoryLabel(rawCategory);
    const category = configuredValueLabel(categoryLabels, rawCategory) ?? hostLabel;
    const status = categoryStatus(rawCategory);
    const color = this.configuredColor(rawCategory, hostLabel)
      ?? (status ? statusColor(status) : undefined)
      ?? (palette.length ? palette[index % palette.length] : undefined);
    return { category, value, ...(color ? { color } : {}), ...(category !== rawCategory ? { id: rawCategory } : {}) };
  }

  /** The `categoryColors` entry of a category (raw value, case-insensitive, then the label), resolved. */
  private configuredColor(rawCategory: string, label: string): string | undefined {
    const colors = this.config?.categoryColors;
    if (!colors) {
      return undefined;
    }
    const lower = rawCategory.toLowerCase();
    // Own keys only: `in` would also match inherited members (`constructor`, `toString`, ...).
    const own = (k: string): boolean => Object.prototype.hasOwnProperty.call(colors, k);
    const key = own(rawCategory) ? rawCategory
      : Object.keys(colors).find(k => k.toLowerCase() === lower) ?? (own(label) ? label : undefined);
    return key !== undefined ? resolveChartColor(colors[key]) : undefined;
  }

  /** Display name of a raw category: the host label resolver, else `humanizeCategory`. */
  private categoryLabel(rawCategory: string): string {
    const defaultText = humanizeCategory(rawCategory);
    if (!this.labelResolver) {
      return defaultText;
    }
    const dataSource = this.config?.dataSource;
    const attribute = dataSource?.type === 'constructionKitQuery'
      ? (dataSource as ConstructionKitQueryDataSource).groupBy ?? this.config?.categoryField ?? ''
      : this.config?.categoryField ?? '';
    return resolveMeshBoardLabel(this.labelResolver, { kind: 'chartCategory', attribute, value: rawCategory, defaultText });
  }

  private readonly _labelSettings = signal<PieChartLabelSettings>({
    visible: false,
    content: (e) => e.category
  });
  /**
   * Series label options incl. the theme text colour (new object only when either changes). It also
   * depends on the format locale: the label `content` callback formats when Kendo draws, and Kendo
   * redraws the labels only for a new options object, so a live locale switch needs one (AB#11195).
   */
  readonly labelSettings = computed(() => {
    this.formatLocale();
    return { ...this._labelSettings(), color: this.chartTheme().text };
  });

  /** Connector lines of outside labels: theme coloured when `labelPosition: 'outside'` is set, else the chart default (AB#5622). */
  private readonly _explicitOutsideLabels = signal(false);
  readonly connectors = computed(() => this._explicitOutsideLabels()
    ? { color: this.chartTheme().muted, width: 1, padding: 4 }
    : undefined);

  private updateLabelSettings(): void {
    const position = this.config?.labelPosition;
    const minPercent = Math.max(0, Number(this.config?.hideLabelsBelowPercent) || 0);
    this._explicitOutsideLabels.set(this.config?.showLabels === true && position === 'outside');
    this._labelSettings.set({
      visible: this.config?.showLabels === true && position !== 'none',
      ...(position === 'inside' || position === 'outside' ? { position: KENDO_LABEL_POSITION[position] } : {}),
      content: (e: { category: string; value: number; percentage?: number }) => {
        if (minPercent > 0 && typeof e.percentage === 'number' && e.percentage * 100 < minPercent) {
          return '';
        }
        const maxLen = 20;
        const name = e.category.length > maxLen ? e.category.substring(0, maxLen) + '...' : e.category;
        return `${name}: ${this.formatValue(e.value)}`;
      }
    });
  }

  ngOnInit(): void {
    this.updateLabelSettings();
    this.loadData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config']) {
      this.updateLabelSettings();
      if (!changes['config'].firstChange) {
        this.loadData();
      }
    }
  }

  refresh(): void {
    this.loadData();
  }

  hasValidConfig(): boolean {
    if (!this.config?.dataSource) return false;

    if (this.config.dataSource.type === 'persistentQuery') {
      const ds = this.config.dataSource as PersistentQueryDataSource;
      return !!(ds.queryRtId && this.config.categoryField && this.config.valueField);
    }

    if (this.config.dataSource.type === 'constructionKitQuery') {
      const ds = this.config.dataSource as ConstructionKitQueryDataSource;
      return !!ds.queryTarget;
    }

    return false;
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

    const dataSource = this.config?.dataSource;

    this._isLoading.set(true);
    this._error.set(null);

    try {
      if (dataSource.type === 'constructionKitQuery') {
        await this.loadCkQueryData(dataSource as ConstructionKitQueryDataSource);
      } else if (dataSource.type === 'persistentQuery') {
        await this.loadPersistentQueryData(dataSource as PersistentQueryDataSource);
      } else {
        this._error.set({ text: 'unsupportedDataSource', values: { type: String(dataSource.type) } });
        this._isLoading.set(false);
      }
    } catch (err) {
      console.error('Error loading Pie Chart data:', err);
      this._error.set({ text: 'loadFailed' });
      this._isLoading.set(false);
    }
  }

  /**
   * Loads data from Construction Kit query data source.
   */
  private async loadCkQueryData(dataSource: ConstructionKitQueryDataSource): Promise<void> {
    const result = await this.dataService.fetchCkQueryData(dataSource);

    const chartData = result.items.map(item => ({ category: item.category, value: item.value }));

    this._rawData.set(chartData);
    this._isLoading.set(false);
  }

  /**
   * Loads data from persistent query data source.
   * Note: isNotConfigured() check in loadData() ensures queryRtId is set.
   */
  private async loadPersistentQueryData(dataSource: PersistentQueryDataSource): Promise<void> {
    // Entity-selector scope (AB#7721): pending → stay in the loading state and
    // send no query (the view refreshes once the scope is known); empty → render
    // the empty chart without querying the persisted (unscoped) scope.
    const scope = this.stateService.resolveStreamDataScope(dataSource.entitySelectorId, dataSource.queryFamily, dataSource.ignoreTimeFilter);
    if (scope.kind === 'pending') {
      return;
    }
    if (scope.kind === 'empty') {
      this._rawData.set([]);
      this._isLoading.set(false);
      return;
    }

    const fieldFilter = this.convertFiltersToDto(this.config.filters);
    // queryFamily may be undefined for legacy widget configs — the executor
    // falls back to a one-time lookup by rtId. streamDataArgs is sent
    // unconditionally because the runtime path ignores it.
    const streamDataArgs = this.buildStreamDataArgs();

    const result = await firstValueFrom(
      this.queryExecutor.execute(dataSource.queryFamily, dataSource.queryRtId, {
        fieldFilter: fieldFilter ?? undefined,
        streamDataArgs,
        // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
        scopeRtIds: scope.kind === 'scoped' ? scope.rtIds : undefined
      }).pipe(
        catchError(err => {
          console.error('Error loading Pie Chart data:', err);
          throw err;
        })
      )
    );

    // Extract columns to verify configured fields are present. Both forms (original CK
    // path and engine wire-form) are accepted so saved configs survive the engine's
    // switch to wire-form keys without a migration.
    const columnPaths = result.columns.map(c => c.attributePath);

    const categoryFieldPresent = columnPaths.some(p => matchesAttributePath(p, this.config.categoryField));
    const valueFieldPresent = columnPaths.some(p => matchesAttributePath(p, this.config.valueField));

    if (!categoryFieldPresent || !valueFieldPresent) {
      this._error.set({ text: 'fieldsNotFound' });
      this._isLoading.set(false);
      return;
    }

    const chartData = result.rows
      .filter(row => PieChartWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? ''))
      .map(row => {
        // Resolve each field to its best cell (exact match wins over the loose
        // aggregation-suffix fallback) so a `state` category is not overwritten
        // by the `state_count` aggregation cell — AB#4293.
        const categoryCell = findCellForField(row.cells, this.config.categoryField);
        const valueCell = findCellForField(row.cells, this.config.valueField);

        const category = categoryCell ? String(categoryCell.value ?? '') : '';
        // A null cell is "no data" (e.g. an Integral over an empty window, AB#7975):
        // the slice is left out instead of being shown as 0.
        const noData = valueCell !== undefined && (valueCell.value === null || valueCell.value === undefined);
        let value = 0;
        if (valueCell && !noData) {
          const numValue = typeof valueCell.value === 'number' ? valueCell.value : parseFloat(String(valueCell.value));
          value = isNaN(numValue) ? 0 : numValue;
        }

        return { category, value, noData };
      })
      .filter(item => item.category !== '' && !item.noData) // Filter out empty categories and no-data slices
      .map(({ category, value }) => ({ category, value }));

    this._rawData.set(chartData);
    this._isLoading.set(false);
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
   * Converts widget filter configuration to GraphQL FieldFilterDto format.
   * Resolves MeshBoard variables in filter values before conversion.
   */
  private convertFiltersToDto(filters?: WidgetFilterConfig[]): FieldFilterDto[] | undefined {
    const variables = this.stateService.getVariables();
    return this.variableService.convertToFieldFilterDto(filters, variables);
  }
}
