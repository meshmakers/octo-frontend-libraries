import { Component, Input, OnInit, OnChanges, OnDestroy, SimpleChanges, inject, signal, computed, effect, untracked, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { KpiWidgetConfig, RuntimeEntityData, PersistentQueryDataSource, WidgetFilterConfig } from '../../models/meshboard.models';
import { DashboardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { QueryExecutionResult, QueryExecutorService, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { arrowUpIcon, arrowDownIcon, minusIcon } from '@progress/kendo-svg-icons';
import { catchError, of, firstValueFrom } from 'rxjs';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { applyValueMultiplier, findCellForField, formatWidgetNumber, getNumberFormat, matchesAttributePath, WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';
import { injectMeshBoardFormatLocale, injectWidgetTextResolver, WidgetTextResolver } from '../../utils/meshboard-language';
import {
  DEFAULT_MESHBOARD_FORMULA_MESSAGES,
  evaluateFormula,
  findVariableCycles,
  FormulaEvaluationResult,
  MESHBOARD_FORMULA_I18N_AREA
} from '../../utils/meshboard-formula';
import { normalizeKpiDecimalPlaces } from '../../utils/kpi-decimal-places';
import { QueryFamily } from '../../utils/query-family';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { hasTimeShiftCaption } from '../../components/time-shift-caption/time-shift-caption.component';
import { injectMeshBoardMessages } from '../../utils/meshboard-messages';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the KPI widget: keys `MM.OCTO_MESHBOARD.KPI_WIDGET.<member>`. */
export const KPI_WIDGET_I18N_AREA = 'KPI_WIDGET';
/** English defaults of the KPI widget texts (mirrored in i18n/en.json). */
export const DEFAULT_KPI_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load data',
  countLoadFailed: 'Failed to load count',
  circularVariableReference: 'Circular variable reference',
};

/** Change of the current period against the shifted value (AB#9245), as shown under the value. */
export interface KpiChange {
  text: string;
  /** Arrow: an increase is up, a decrease down. */
  direction: 'up' | 'down' | 'neutral';
  /** Colour: an increase is good unless `increaseIsGood` is `false`. */
  tone: 'good' | 'bad' | 'neutral';
}

@Component({
  selector: 'mm-kpi-widget',
  standalone: true,
  imports: [CommonModule, SVGIconModule, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  templateUrl: './kpi-widget.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './kpi-widget.component.scss'
})
export class KpiWidgetComponent implements DashboardWidget<KpiWidgetConfig, RuntimeEntityData>, OnInit, OnChanges, OnDestroy {
  private readonly dataService = inject(DashboardDataService);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);
  private readonly texts = injectMeshBoardMessages();

  /**
   * Row __typenames KPI extraction recognises.
   * Runtime queries discriminate; stream-data queries collapse all kinds
   * (simple / aggregation / grouped / downsampling) into `StreamDataQueryRow`.
   */
  private static readonly SUPPORTED_ROW_TYPES: ReadonlySet<string> = new Set([
    'RtAggregationQueryRow',
    'RtGroupingAggregationQueryRow',
    'StreamDataQueryRow'
  ]);

  @Input() config!: KpiWidgetConfig;

  protected readonly arrowUpIcon = arrowUpIcon;
  protected readonly arrowDownIcon = arrowDownIcon;
  protected readonly minusIcon = minusIcon;

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _data = signal<RuntimeEntityData | null>(null);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_KPI_WIDGET_MESSAGES, string>>>(null);

  /** Value of the query over the unshifted board window; `undefined` while not queried (AB#9245). */
  private readonly _currentValue = signal<number | string | null | undefined>(undefined);
  private loadGeneration = 0;

  readonly isLoading = this._isLoading.asReadonly();
  readonly data = this._data.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.widgetTexts()));

  /**
   * Signal mirror of the `config` input, so computeds re-run when the config
   * changes (the input itself is a plain property). Falls back to the input
   * before the first lifecycle hook.
   */
  private readonly _config = signal<KpiWidgetConfig | undefined>(undefined);

  private currentConfig(): KpiWidgetConfig | undefined {
    return this._config() ?? this.config;
  }

  private readonly formatLocale: ReturnType<typeof injectMeshBoardFormatLocale>;
  private readonly widgetText: WidgetTextResolver;
  /** Texts of the widget itself (load errors, formula cycle) in the host language. */
  protected readonly widgetTexts: Signal<typeof DEFAULT_KPI_WIDGET_MESSAGES>;
  /** Formula messages in the host language. */
  private readonly formulaTexts: Signal<typeof DEFAULT_MESHBOARD_FORMULA_MESSAGES>;

  /** Prefix in the host language (`prefixes`, else `prefix`); '' = none. */
  readonly prefix = computed(() => this.localized('prefixes', this.currentConfig()?.prefix, this.currentConfig()?.prefixes));
  /** Suffix (unit) in the host language (`suffixes`, else `suffix`); '' = none. */
  readonly suffix = computed(() => this.localized('suffixes', this.currentConfig()?.suffix, this.currentConfig()?.suffixes));

  private localized(field: string, fallback: string | undefined, texts: unknown): string {
    const config = this.currentConfig();
    return this.widgetText(`widget "${config?.title}" (${config?.id})`, field, fallback ?? '', texts);
  }

  private get numberLocale(): string {
    return this.formatLocale() ?? WIDGET_NUMBER_LOCALE;
  }

  constructor() {
    this.widgetTexts = injectMeshBoardTexts(KPI_WIDGET_I18N_AREA, DEFAULT_KPI_WIDGET_MESSAGES);
    this.formulaTexts = injectMeshBoardTexts(MESHBOARD_FORMULA_I18N_AREA, DEFAULT_MESHBOARD_FORMULA_MESSAGES);
    this.widgetText = injectWidgetTextResolver();
    this.formatLocale = injectMeshBoardFormatLocale();
    // Publishes the raw value as runtime MeshBoard variable (AB#5364).
    effect(() => {
      const config = this.currentConfig();
      if (!config) return;
      const name = config.outputVariableName?.trim();
      const value = name ? this.publishedValue() : null;
      untracked(() => {
        if (name && value !== null) {
          this.stateService.setWidgetVariable(config.id, name, value);
        } else {
          this.stateService.clearWidgetVariable(config.id);
        }
      });
    });
  }

  /**
   * Check if widget is not configured (needs data source setup).
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    const dataSource = this.config?.dataSource;
    if (!dataSource) return true;
    if (dataSource.type === 'runtimeEntity') {
      // For _count aggregation, only need ckTypeId
      if (this.config?.valueAttribute === '_count') {
        return !dataSource.ckTypeId;
      }
      return !dataSource.rtId && !dataSource.ckTypeId;
    }
    if (dataSource.type === 'persistentQuery') {
      return !dataSource.queryRtId;
    }
    if (dataSource.type === 'static') {
      if (this.isFormulaMode()) {
        return !this.config.formula?.trim();
      }
      return false;
    }
    return false;
  }

  /** True when the value is computed from a formula (AB#5364). */
  isFormulaMode(): boolean {
    return this.currentConfig()?.valueMode === 'formula';
  }

  /**
   * Formula evaluation result, live over the MeshBoard variables.
   * `null` outside formula mode. A widget in a circular reference is not evaluated,
   * otherwise publishing would ping-pong between the widgets of the cycle.
   */
  private readonly formulaResult = computed<FormulaEvaluationResult | null>(() => {
    const config = this.currentConfig();
    if (config?.valueMode !== 'formula') return null;
    const configuredNames = (this.stateService.meshBoardConfig().variables ?? []).map(v => v.name);
    if (findVariableCycles(this.stateService.widgets(), configuredNames).has(config.id)) {
      return { status: 'error', error: this.widgetTexts().circularVariableReference };
    }
    return evaluateFormula(config.formula, this.stateService.getVariables(), this.expressionEvaluator, this.formulaTexts());
  });

  /** Error message of the formula (syntax, evaluation or circular reference). */
  readonly formulaError = computed(() => {
    const result = this.formulaResult();
    return result?.status === 'error' ? result.error : null;
  });

  /**
   * Tooltip of the value: the reason a formula result is shown as `-` although every
   * variable has a value (non-finite result, e.g. division by zero; AB#7950), else `null`.
   */
  readonly valueTooltip = computed(() => {
    const result = this.formulaResult();
    return result?.status === 'nonFinite' ? result.reason : null;
  });

  /**
   * Unformatted value: the formula result, or the value taken from the loaded data
   * (query values already scaled by `valueMultiplier`).
   */
  readonly rawValue = computed<unknown>(() => {
    const formulaResult = this.formulaResult();
    if (formulaResult) {
      return formulaResult.status === 'ok' ? formulaResult.value : null;
    }

    const data = this._data();
    if (!data) return null;
    const config = this.currentConfig();

    // Determine attribute name based on data source type
    let attributeName: string | undefined;
    if (config?.dataSource?.type === 'persistentQuery') {
      attributeName = '_queryValue';
    } else if (config?.dataSource?.type === 'static') {
      attributeName = config.dataSource.data ? config.valueAttribute : '_staticValue';
    } else {
      attributeName = config?.valueAttribute;
    }

    // First check for system properties (direct properties on RuntimeEntityData)
    const systemValue = this.getSystemPropertyValue(data, attributeName);
    if (systemValue !== undefined) {
      return systemValue;
    }

    // Then check in the attributes array
    return data.attributes?.find(a => a.attributeName === attributeName)?.value ?? null;
  });

  readonly value = computed(() => this.formatDisplayValue(this.rawValue()));

  /**
   * Value published as output variable: the raw value as string, or `null` while
   * there is none (nothing loaded, pending formula, unresolved placeholder, failed load).
   * During a refresh the last value stays published, so dependents do not flicker to `-`.
   */
  private readonly publishedValue = computed<string | null>(() => {
    if (this._error()) return null;
    const raw = this.rawValue();
    if (raw === null || raw === undefined) return null;
    const str = String(raw);
    if (str === '' || str === 'null' || this.variableService.hasUnresolvedVariables(str)) {
      return null;
    }
    return str;
  });

  /**
   * Gets a system property value from RuntimeEntityData.
   * System properties are top-level properties like rtId, ckTypeId, rtWellKnownName.
   */
  private getSystemPropertyValue(data: RuntimeEntityData, propertyName?: string): unknown | undefined {
    if (!propertyName) return undefined;

    // Support both with and without underscore prefix for system properties
    const normalizedName = propertyName.startsWith('_') ? propertyName.substring(1) : propertyName;

    switch (normalizedName) {
      case 'rtId':
        return data.rtId;
      case 'ckTypeId':
        return data.ckTypeId;
      case 'rtWellKnownName':
        return data.rtWellKnownName;
      case 'rtCreationDateTime':
        return data.rtCreationDateTime;
      case 'rtChangedDateTime':
        return data.rtChangedDateTime;
      default:
        return undefined;
    }
  }

  /**
   * Formats a value for display in the KPI widget.
   * Numbers are formatted with locale, strings are displayed as-is.
   * Unresolved variable placeholders (e.g. ${variableName}) are shown as '-'.
   */
  private formatDisplayValue(value: unknown): string {
    // Handle null/undefined/string "null"
    if (value === null || value === undefined || value === 'null') {
      return '-';
    }

    // Handle unresolved variable placeholders
    const strValue = String(value);
    if (this.variableService.hasUnresolvedVariables(strValue)) {
      return '-';
    }

    // Handle empty string
    if (strValue === '') {
      return '-';
    }

    const decimals = normalizeKpiDecimalPlaces(this.currentConfig()?.decimalPlaces);
    if (decimals !== undefined) {
      return this.formatWithDecimals(value, strValue, decimals);
    }

    const numValue = typeof value === 'number' ? value : parseFloat(strValue);

    if (isNaN(numValue)) {
      // Not a number, return as string
      return strValue;
    }

    return numValue.toLocaleString(this.numberLocale, {
      minimumFractionDigits: numValue % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: 2
    });
  }

  private static strictNumber(text: string): number {
    const trimmed = text.trim();
    return trimmed === '' ? NaN : Number(trimmed);
  }

  private formatWithDecimals(value: unknown, strValue: string, decimals: number): string {
    const numValue = typeof value === 'number' ? value : KpiWidgetComponent.strictNumber(strValue);
    if (typeof value === 'number' ? isNaN(numValue) : !Number.isFinite(numValue)) {
      return strValue;
    }

    const negative = numValue < 0 || Object.is(numValue, -0);
    const shown = negative && Number(getNumberFormat('en-US', 0, decimals, false).format(numValue)) === 0 ? 0 : numValue;
    return formatWidgetNumber(shown, decimals, 'exact', this.numberLocale);
  }

  readonly label = computed(() => {
    const data = this._data();
    if (!this.config?.labelAttribute || !data) return '';

    // First check for system properties
    const systemValue = this.getSystemPropertyValue(data, this.config.labelAttribute);
    if (systemValue !== null && systemValue !== undefined && systemValue !== 'null') {
      return String(systemValue);
    }

    // Then check in the attributes array
    if (data.attributes) {
      const attr = data.attributes.find(a => a.attributeName === this.config.labelAttribute);
      if (attr && attr.value !== null && attr.value !== undefined && attr.value !== 'null') {
        return String(attr.value);
      }
    }
    return '';
  });

  readonly trendIcon = computed(() => {
    switch (this.config?.trend) {
      case 'up': return this.arrowUpIcon;
      case 'down': return this.arrowDownIcon;
      default: return this.minusIcon;
    }
  });

  readonly trendClass = computed(() => {
    switch (this.config?.trend) {
      case 'up': return 'trend-up';
      case 'down': return 'trend-down';
      default: return 'trend-neutral';
    }
  });

  /**
   * True when the KPI shows the change to the current period: `showChange` on a persistent query
   * whose time shift applies (the rule of the time-shift caption, AB#9095).
   */
  readonly changeApplies = computed(() => {
    const config = this.currentConfig();
    return config?.showChange === true && hasTimeShiftCaption(config, this.stateService);
  });

  readonly change = computed<KpiChange | null>(() => {
    if (!this.changeApplies() || this._error()) return null;
    const current = this._currentValue();
    if (current === undefined) return null;
    return this.formatChange(current, this.rawValue());
  });

  readonly changeArrow = computed(() => {
    switch (this.change()?.direction) {
      case 'up': return '\u25B2';
      case 'down': return '\u25BC';
      default: return null;
    }
  });

  readonly changeCue = computed(() => {
    switch (this.change()?.tone) {
      case 'good': return this.texts().kpiChangeFavourable;
      case 'bad': return this.texts().kpiChangeUnfavourable;
      default: return null;
    }
  });

  readonly comparisonText = computed(() => {
    const comparisonText = this.localized('comparisonTexts', this.currentConfig()?.comparisonText, this.currentConfig()?.comparisonTexts);
    if (!comparisonText) return null;
    const variables = this.stateService.getVariables();
    return this.variableService.resolveVariables(comparisonText, variables);
  });

  ngOnInit(): void {
    this._config.set(this.config);
    this.loadData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config']) {
      const previous = changes['config'].previousValue as KpiWidgetConfig | undefined;
      if (previous && previous.id !== this.config?.id) {
        this.stateService.clearWidgetVariable(previous.id);
      }
      this._config.set(this.config);
      if (!changes['config'].firstChange) {
        this.loadData();
      }
    }
  }

  ngOnDestroy(): void {
    this.loadGeneration++;
    if (this.config?.id) {
      this.stateService.clearWidgetVariable(this.config.id);
    }
  }

  refresh(): void {
    this.loadData();
  }

  private loadData(): void {
    this.loadGeneration++;
    this._isLoading.set(false);
    // Skip loading if widget is not configured - isNotConfigured() handles the display
    if (this.isNotConfigured()) {
      return;
    }

    const dataSource = this.config?.dataSource;

    if (this.isFormulaMode()) {
      // Formula values are computed live from the variables (see formulaResult)
      this._data.set(null);
      this._error.set(null);
      return;
    }

    if (dataSource.type === 'static' && dataSource.data) {
      this._data.set(dataSource.data as RuntimeEntityData);
      this._error.set(null);
      return;
    }

    if (dataSource.type === 'static') {
      // Resolve static value with variable substitution
      const staticValue = this.config.staticValue ?? '';
      const variables = this.stateService.getVariables();
      const resolvedValue = this.variableService.resolveVariables(staticValue, variables);

      const staticEntity: RuntimeEntityData = {
        rtId: 'static-entity',
        ckTypeId: 'system.static',
        attributes: [{ attributeName: '_staticValue', value: resolvedValue }],
        associations: []
      };
      this._data.set(staticEntity);
      this._error.set(null);
      return;
    }

    if (dataSource.type === 'persistentQuery') {
      this.loadPersistentQueryData();
      return;
    }

    if (dataSource.type === 'runtimeEntity') {
      // Special case: _count needs to fetch multiple entities and count them
      if (this.config.valueAttribute === '_count') {
        this.loadCountData();
        return;
      }

      // Normal case: fetch single entity and display attribute
      // Note: isNotConfigured() check at top of loadData() ensures rtId and ckTypeId are set
      const generation = this.loadGeneration;
      this._isLoading.set(true);
      this._error.set(null);

      this.dataService.fetchEntityWithAssociations(dataSource.rtId!, dataSource.ckTypeId!)
        .pipe(
          catchError(err => {
            if (generation === this.loadGeneration) {
              console.error('Error loading KPI data:', err);
              this._error.set({ text: 'loadFailed' });
            }
            return of(null);
          })
        )
        .subscribe(entityData => {
          if (generation !== this.loadGeneration) return;
          this._data.set(entityData);
          this._isLoading.set(false);
        });
    }
  }

  private async loadCountData(): Promise<void> {
    // Note: isNotConfigured() check in loadData() ensures ckTypeId is set
    const dataSource = this.config.dataSource;
    if (dataSource.type !== 'runtimeEntity') return;
    const generation = this.loadGeneration;

    this._isLoading.set(true);
    this._error.set(null);

    try {
      // Use aggregation queries for count, passing any configured filters
      const queries = [{
        id: 'count',
        aggregation: 'count' as const,
        ckTypeId: dataSource.ckTypeId!,
        filters: this.config.filters
      }];

      const results = await this.dataService.fetchAggregations(queries);
      if (generation !== this.loadGeneration) return;
      const count = results.get('count') ?? 0;

      // Create a synthetic entity with the count as an attribute
      const countEntity: RuntimeEntityData = {
        rtId: 'count-entity',
        ckTypeId: 'system.count',
        attributes: [{ attributeName: '_count', value: count }],
        associations: []
      };
      this._data.set(countEntity);
      this._isLoading.set(false);
    } catch (err) {
      if (generation !== this.loadGeneration) return;
      console.error('Error loading count data:', err);
      this._error.set({ text: 'countLoadFailed' });
      this._isLoading.set(false);
    }
  }

  private async loadPersistentQueryData(): Promise<void> {
    // Note: isNotConfigured() check in loadData() ensures queryRtId is set
    const dataSource = this.config.dataSource as PersistentQueryDataSource;
    const generation = this.loadGeneration;

    this._isLoading.set(true);
    this._error.set(null);
    this._currentValue.set(undefined);

    try {
      const fieldFilter = this.convertFiltersToDto(this.config.filters);
      // queryFamily may be undefined for legacy widget configs — the executor
      // falls back to a one-time lookup by rtId. streamDataArgs is sent
      // unconditionally because the runtime path ignores it.
      // Entity-selector scope (AB#7721): pending → stay in the loading state and
      // send no query (the view refreshes once the scope is known); empty → show
      // the no-data value '-' without querying the persisted (unscoped) scope.
      const comparison = this.changeApplies()
        ? this.stateService.resolveStreamDataComparisonTimeArgs(dataSource.ignoreTimeFilter, dataSource.timeShift)
        : undefined;
      const lookupFamily = !!comparison && !dataSource.queryFamily;
      if (lookupFamily
        && this.stateService.resolveStreamDataScope(dataSource.entitySelectorId, dataSource.queryFamily, dataSource.ignoreTimeFilter).kind === 'empty') {
        this._data.set(null);
        this._isLoading.set(false);
        return;
      }
      const family = lookupFamily
        ? await this.queryExecutor.resolveFamily(dataSource.queryRtId)
        : dataSource.queryFamily;
      if (generation !== this.loadGeneration) return;

      const scope = this.stateService.resolveStreamDataScope(dataSource.entitySelectorId, dataSource.queryFamily, dataSource.ignoreTimeFilter);
      if (scope.kind === 'pending') {
        return;
      }
      if (scope.kind === 'empty') {
        this._data.set(null);
        this._isLoading.set(false);
        return;
      }
      const scopeRtIds = scope.kind === 'scoped' ? scope.rtIds : undefined;
      const execute = (
        family: QueryFamily | undefined,
        streamDataArgs: StreamDataExecutionArgs | undefined,
        silentErrors = false
      ): Promise<QueryExecutionResult> => firstValueFrom(
        this.queryExecutor.execute(family, dataSource.queryRtId, {
          fieldFilter: fieldFilter ?? undefined,
          streamDataArgs,
          // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
          scopeRtIds,
          ...(silentErrors && { silentErrors })
        }).pipe(
          catchError(err => {
            console.error('Error loading KPI query data:', err);
            throw err;
          })
        )
      );

      if (comparison && family === 'streamData') {
        execute(family, this.buildStreamDataArgs(comparison.current), true)
          .then(result => this.queryValue(result, null))
          .then(currentValue => {
            if (generation === this.loadGeneration) {
              this._currentValue.set(currentValue);
            }
          })
          .catch(() => undefined);
      }

      const shiftedTimeArgs = comparison?.shifted
        ?? this.stateService.resolveStreamDataTimeArgs(dataSource.ignoreTimeFilter, dataSource.timeShift);
      const value = this.queryValue(await execute(family, this.buildStreamDataArgs(shiftedTimeArgs)));
      if (generation !== this.loadGeneration) return;

      // Create a synthetic entity with the value
      const kpiEntity: RuntimeEntityData = {
        rtId: 'query-entity',
        ckTypeId: 'system.query',
        attributes: [{ attributeName: '_queryValue', value }],
        associations: []
      };
      this._data.set(kpiEntity);
      this._isLoading.set(false);

    } catch (err) {
      if (generation !== this.loadGeneration) return;
      console.error('Error loading KPI query data:', err);
      this._error.set({ text: 'loadFailed' });
      this._isLoading.set(false);
    }
  }

  /**
   * The KPI value of a query result by `queryMode`, scaled by the optional unit factor
   * (e.g. 1 for an Integral over kW → kWh, 0.001 for W → kWh). The factor applies to numeric
   * values only; strings and null (no data) pass through unchanged.
   */
  private queryValue(result: QueryExecutionResult, withoutRow: 0 | null = 0): number | string | null {
    let value: number | string | null = 0;
    switch (this.config.queryMode ?? 'simpleCount') {
      case 'simpleCount':
        value = result.totalCount;
        break;

      case 'aggregation':
        value = KpiWidgetComponent.orWithoutRow(this.extractAggregationValue(result, withoutRow === null), withoutRow);
        break;

      case 'groupedAggregation':
        value = KpiWidgetComponent.orWithoutRow(this.extractGroupedAggregationValue(result), withoutRow);
        break;
    }
    return applyValueMultiplier(value, this.config.valueMultiplier);
  }

  /**
   * Change line: current - shifted in the KPI's unit and decimals, and change / |shifted| x 100 with
   * one decimal, both with sign and never "-0"; an en dash without a base value (shifted 0 or no data).
   */
  private formatChange(current: unknown, shifted: unknown): KpiChange {
    const base = KpiWidgetComponent.finiteNumber(shifted);
    const now = KpiWidgetComponent.finiteNumber(current);
    if (base === null || now === null || base === 0) {
      return { text: '\u2013', direction: 'neutral', tone: 'neutral' };
    }
    const decimals = normalizeKpiDecimalPlaces(this.currentConfig()?.decimalPlaces);
    const diff = now - base;
    const shownDiff = Number(getNumberFormat('en-US', 0, decimals ?? 2, false).format(Math.abs(diff)));
    const diffText = decimals !== undefined
      ? formatWidgetNumber(shownDiff, decimals, 'exact', this.numberLocale)
      : shownDiff.toLocaleString(this.numberLocale, { minimumFractionDigits: shownDiff % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 });
    const percent = shownDiff === 0 ? 0 : diff / Math.abs(base) * 100;
    const shownPercent = Number(getNumberFormat('en-US', 0, 1, false).format(Math.abs(percent)));
    const percentText = formatWidgetNumber(shownPercent, 1, 'exact', this.numberLocale);
    const sign = (shown: number, raw: number): string => shown === 0 ? '' : raw > 0 ? '+' : '\u2212';
    const config = this.currentConfig();
    const suffix = this.suffix();
    const unit = suffix ? ` ${suffix}` : '';
    const direction = shownDiff === 0 ? 'neutral' : diff > 0 ? 'up' : 'down';
    const good = config?.increaseIsGood === false ? 'down' : 'up';
    return {
      text: `${sign(shownDiff, diff)}${diffText}${unit} (${sign(shownPercent, percent)}${percentText} %)`,
      direction,
      tone: direction === 'neutral' ? 'neutral' : direction === good ? 'good' : 'bad'
    };
  }

  private static orWithoutRow(value: number | string | null | undefined, withoutRow: 0 | null): number | string | null {
    return value === undefined ? withoutRow : value;
  }

  private static finiteNumber(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    const parsed = KpiWidgetComponent.strictNumber(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private buildStreamDataArgs(timeArgs: { from: Date; to: Date } | undefined): StreamDataExecutionArgs | undefined {
    const ds = this.config.dataSource as PersistentQueryDataSource;
    const rtIds = this.stateService.resolveStreamDataRtIds(ds.entitySelectorId);
    if (!timeArgs && !rtIds) {
      return undefined;
    }
    return { ...timeArgs, rtIds };
  }

  private extractAggregationValue(queryResult: QueryExecutionResult, comparison = false): number | string | null | undefined {
    const firstRow = queryResult.rows.find(row =>
      KpiWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? '')
    );
    if (!firstRow) return undefined;

    const valueField = this.config.queryValueField;
    for (const cell of firstRow.cells) {
      if (valueField && matchesAttributePath(cell.attributePath, valueField)) {
        return this.extractCellValue(cell.value);
      }
    }
    if (comparison && (valueField || firstRow.cells.length === 0)) return undefined;

    // Fallback: return first cell value if no specific field configured
    return firstRow.cells.length > 0 ? this.extractCellValue(firstRow.cells[0].value) : 0;
  }

  private extractGroupedAggregationValue(queryResult: QueryExecutionResult): number | string | null | undefined {
    const categoryField = this.config.queryCategoryField;
    const categoryValue = this.config.queryCategoryValue;
    const valueField = this.config.queryValueField;

    if (!categoryField || !categoryValue || !valueField) {
      return 0;
    }

    for (const row of queryResult.rows) {
      if (!KpiWidgetComponent.SUPPORTED_ROW_TYPES.has(row.__typename ?? '')) continue;

      const categoryCell = findCellForField(row.cells, categoryField);
      if (categoryCell && String(categoryCell.value) === categoryValue) {
        const valueCell = findCellForField(row.cells, valueField);
        return valueCell ? this.extractCellValue(valueCell.value) : undefined;
      }
    }

    return undefined;
  }

  /**
   * Extracts a cell value, preserving strings and converting numbers.
   * Returns the value as-is if it's a string, or parses it as a number.
   * A null cell is "no data" (e.g. an Integral over an empty window, AB#7921) and
   * stays null, so the KPI shows its empty state instead of a misleading 0.
   */
  private extractCellValue(value: unknown): number | string | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      if (normalizeKpiDecimalPlaces(this.currentConfig()?.decimalPlaces) !== undefined) {
        const strict = KpiWidgetComponent.strictNumber(value);
        return Number.isFinite(strict) ? strict : value;
      }
      // Try to parse as number first
      const parsed = parseFloat(value);
      // If it's a valid number, return as number; otherwise return the string
      return isNaN(parsed) ? value : parsed;
    }
    // For other types (boolean, object), convert to string
    return String(value);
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
