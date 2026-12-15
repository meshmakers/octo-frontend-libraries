import { EnvironmentProviders, makeEnvironmentProviders, inject, provideAppInitializer, Provider } from '@angular/core';
import { WidgetRegistryService, WidgetConfigResult, BaseWidgetConfig, PersistedWidgetData, WidgetPersistenceData } from '../services/widget-registry.service';
import { DEFAULT_WIDGET_TYPES_MESSAGES } from './widget-type-texts';
import {
  AnyWidgetConfig,
  RuntimeEntityDataSource,
  PersistentQueryDataSource,
  AggregationDataSource,
  ServiceCallDataSource,
  ConstructionKitQueryDataSource,
  RepeaterQueryDataSource,
  EntityCardWidgetConfig,
  KpiWidgetConfig,
  EntityWithAssociationsWidgetConfig,
  TableWidgetConfig,
  TableValueMarkerConfig,
  GaugeWidgetConfig,
  PieChartWidgetConfig,
  BarChartWidgetConfig,
  LineChartWidgetConfig,
  LineChartSeriesDefinition,
  LineChartSeriesDisplayOptions,
  LINE_CHART_BUCKET_MINUTES,
  SeriesMissingValues,
  HeatmapWidgetConfig,
  HeatmapTimeWindow,
  StatsGridWidgetConfig,
  StatusIndicatorWidgetConfig,
  ServiceHealthWidgetConfig,
  WidgetGroupConfig,
  MarkdownWidgetConfig,
  StatusListWidgetConfig,
  SummaryCardWidgetConfig,
  AlertBannerWidgetConfig,
  AlertListWidgetConfig,
  AiInsightsWidgetConfig,
  DataSource,
  WidgetFilterConfig,
  LocalizedChartValueLabels,
  MeshBoardTimeShift
} from '../models/meshboard.models';
import { normalizeTimeShift } from '../utils/time-shift';

// Widget Components
import { EntityCardWidgetComponent } from '../widgets/entity-card-widget/entity-card-widget.component';
import { KpiWidgetComponent } from '../widgets/kpi-widget/kpi-widget.component';
import { EntityAssociationsWidgetComponent } from '../widgets/entity-associations-widget/entity-associations-widget.component';
import { TableWidgetComponent } from '../widgets/table-widget/table-widget.component';
import { GaugeWidgetComponent } from '../widgets/gauge-widget/gauge-widget.component';
import { PieChartWidgetComponent } from '../widgets/pie-chart-widget/pie-chart-widget.component';
import { BarChartWidgetComponent } from '../widgets/bar-chart-widget/bar-chart-widget.component';
import { LineChartWidgetComponent } from '../widgets/line-chart-widget/line-chart-widget.component';
import { StatsGridWidgetComponent } from '../widgets/stats-grid-widget/stats-grid-widget.component';
import { StatusIndicatorWidgetComponent } from '../widgets/status-indicator-widget/status-indicator-widget.component';
import { ServiceHealthWidgetComponent } from '../widgets/service-health-widget/service-health-widget.component';
import { WidgetGroupComponent } from '../widgets/widget-group/widget-group.component';
import { MarkdownWidgetComponent } from '../widgets/markdown-widget/markdown-widget.component';
import { HeatmapWidgetComponent } from '../widgets/heatmap-widget/heatmap-widget.component';
import { StatusListWidgetComponent } from '../widgets/status-list-widget/status-list-widget.component';
import { StatusListConfigDialogComponent, StatusListConfigResult } from '../widgets/status-list-widget/status-list-config-dialog.component';
import { SummaryCardWidgetComponent } from '../widgets/summary-card-widget/summary-card-widget.component';
import { SummaryCardConfigDialogComponent, SummaryCardConfigResult } from '../widgets/summary-card-widget/summary-card-config-dialog.component';
import { AlertBannerWidgetComponent } from '../widgets/alert-banner-widget/alert-banner-widget.component';
import { AlertBannerConfigDialogComponent, AlertBannerConfigResult } from '../widgets/alert-banner-widget/alert-banner-config-dialog.component';
import { AlertListWidgetComponent } from '../widgets/alert-list-widget/alert-list-widget.component';
import { AlertListConfigDialogComponent, AlertListConfigResult } from '../widgets/alert-list-widget/alert-list-config-dialog.component';
import { AiInsightsWidgetComponent } from '../widgets/ai-insights-widget/ai-insights-widget.component';
import { AiInsightsConfigDialogComponent, AiInsightsConfigResult } from '../widgets/ai-insights-widget/ai-insights-config-dialog.component';
// Note: ProcessWidget registration moved to process-widget-registration.ts for lazy loading
// Use provideProcessWidget() or registerProcessWidget() to enable Process Diagram widgets

// Config Dialog Components
import { EntityCardConfigDialogComponent, EntityCardConfigResult } from '../widgets/entity-card-widget/entity-card-config-dialog.component';
import { KpiConfigDialogComponent, KpiConfigResult } from '../widgets/kpi-widget/kpi-config-dialog.component';
import { AssociationsConfigDialogComponent, AssociationsConfigResult } from '../widgets/entity-associations-widget/associations-config-dialog.component';
import { TableConfigDialogComponent, TableConfigResult } from '../widgets/table-widget/table-config-dialog.component';
import { GaugeConfigDialogComponent, GaugeConfigResult } from '../widgets/gauge-widget/gauge-config-dialog.component';
import { PieChartConfigDialogComponent, PieChartConfigResult } from '../widgets/pie-chart-widget/pie-chart-config-dialog.component';
import { BarChartConfigDialogComponent, BarChartConfigResult } from '../widgets/bar-chart-widget/bar-chart-config-dialog.component';
import { LineChartConfigDialogComponent, LineChartConfigResult } from '../widgets/line-chart-widget/line-chart-config-dialog.component';
import { StatsGridConfigDialogComponent, StatsGridConfigResult } from '../widgets/stats-grid-widget/stats-grid-config-dialog.component';
import { StatusIndicatorConfigDialogComponent, StatusIndicatorConfigResult } from '../widgets/status-indicator-widget/status-indicator-config-dialog.component';
import { ServiceHealthConfigDialogComponent, ServiceHealthConfigResult } from '../widgets/service-health-widget/service-health-config-dialog.component';
import { WidgetGroupConfigDialogComponent, WidgetGroupConfigResult } from '../widgets/widget-group/widget-group-config-dialog.component';
import { MarkdownConfigDialogComponent, MarkdownConfigResult } from '../widgets/markdown-widget/markdown-config-dialog.component';
import { HeatmapConfigDialogComponent, HeatmapConfigResult } from '../widgets/heatmap-widget/heatmap-config-dialog.component';
import { isValidHeatmapTimeWindow } from '../widgets/heatmap-widget/heatmap-buckets';

/**
 * Helper to extract data source info from widget config
 */
function getDataSourceInfo(widget: AnyWidgetConfig): { ckTypeId?: string; rtId?: string } {
  if (widget.dataSource.type === 'runtimeEntity') {
    return {
      ckTypeId: widget.dataSource.ckTypeId,
      rtId: widget.dataSource.rtId
    };
  }
  return {};
}

/**
 * Helper to create a RuntimeEntityDataSource
 */
function createDataSource(result: WidgetConfigResult, includeAssociations = false): RuntimeEntityDataSource {
  return {
    type: 'runtimeEntity',
    ckTypeId: result.ckTypeId,
    rtId: result.rtId,
    includeAssociations
  };
}

// ========== SOLID: Persistence Helpers ==========

/**
 * Parses the JSON config string from persisted data.
 */
function parseConfig(data: PersistedWidgetData): Record<string, unknown> {
  return data.config ? JSON.parse(data.config) : {};
}

/**
 * Row action, value markers and label fields of a persisted table config (AB#7728). Tolerates
 * foreign values: a row action without a label, markers without field or tooltip and label fields
 * that are no non-empty strings are dropped.
 */
export function parseTableRowExtras(config: Record<string, unknown>): Pick<TableWidgetConfig, 'rowAction' | 'valueMarkers' | 'labelFields'> {
  const rawAction = config['rowAction'] as Record<string, unknown> | undefined;
  const label = typeof rawAction?.['label'] === 'string' ? rawAction['label'].trim() : '';
  const rawMarkers = Array.isArray(config['valueMarkers']) ? config['valueMarkers'] as Record<string, unknown>[] : [];
  const valueMarkers: TableValueMarkerConfig[] = rawMarkers
    .filter(m => !!m && typeof m['field'] === 'string' && m['field'] !== '' && typeof m['tooltip'] === 'string')
    .map(m => ({
      field: m['field'] as string,
      tooltip: m['tooltip'] as string,
      ...(m['tooltips'] !== undefined && m['tooltips'] !== null ? { tooltips: m['tooltips'] as Record<string, string> } : {}),
      ...(typeof m['icon'] === 'string' ? { icon: m['icon'] } : {}),
      ...(typeof m['color'] === 'string' ? { color: m['color'] } : {}),
      ...(m['showValue'] === true ? { showValue: true } : {})
    }));
  const rawLabelFields: unknown[] = Array.isArray(config['labelFields']) ? config['labelFields'] : [];
  const labelFields = rawLabelFields.filter((f): f is string => typeof f === 'string' && f !== '');
  return {
    ...(label ? { rowAction: { label, ...(rawAction?.['labels'] !== undefined && rawAction['labels'] !== null ? { labels: rawAction['labels'] as Record<string, string> } : {}) } } : {}),
    ...(valueMarkers.length > 0 ? { valueMarkers } : {}),
    ...(labelFields.length > 0 ? { labelFields } : {})
  };
}

/** The `timeShift` key of a persisted persistent-query config (AB#9094): written only for a valid shift. */
function timeShiftConfig(dataSource: PersistentQueryDataSource): { timeShift?: MeshBoardTimeShift } {
  const timeShift = normalizeTimeShift(dataSource.timeShift);
  return timeShift ? { timeShift } : {};
}

/**
 * Builds a DataSource from persisted data.
 * Maps 'systemQuery' from backend to 'persistentQuery' for frontend.
 */
function buildDataSourceFromPersisted(data: PersistedWidgetData, config: Record<string, unknown>): DataSource {
  if (data.dataSourceType === 'systemQuery' || data.dataSourceType === 'persistentQuery') {
    const persisted: PersistentQueryDataSource = {
      type: 'persistentQuery',
      queryRtId: data.dataSourceRtId ?? (config['queryRtId'] as string) ?? '',
      queryName: config['queryName'] as string | undefined
    };
    const persistedFamily = config['queryFamily'];
    if (persistedFamily === 'runtime' || persistedFamily === 'streamData') {
      persisted.queryFamily = persistedFamily;
    }
    if (typeof config['ignoreTimeFilter'] === 'boolean') {
      persisted.ignoreTimeFilter = config['ignoreTimeFilter'];
    }
    const timeShift = normalizeTimeShift(config['timeShift']);
    if (timeShift) {
      persisted.timeShift = timeShift;
    }
    if (typeof config['entitySelectorId'] === 'string' && config['entitySelectorId']) {
      persisted.entitySelectorId = config['entitySelectorId'];
    }
    // Resolution-aware routing (AB#4290).
    if (config['resolutionAware'] === true) {
      persisted.resolutionAware = true;
    }
    // Group-aggregation (AB#4714) — only meaningful with resolutionAware.
    if (config['aggregateSeriesByGroup'] === true) {
      persisted.aggregateSeriesByGroup = true;
    }
    const persistedAggregation = config['requiredAggregation'];
    if (persistedAggregation === 'AVG' || persistedAggregation === 'MIN' || persistedAggregation === 'MAX'
        || persistedAggregation === 'SUM' || persistedAggregation === 'COUNT') {
      persisted.requiredAggregation = persistedAggregation;
    }
    return persisted;
  }

  if (data.dataSourceType === 'static') {
    return { type: 'static' };
  }

  return {
    type: 'runtimeEntity',
    ckTypeId: data.dataSourceCkTypeId ?? undefined,
    rtId: data.dataSourceRtId ?? undefined
  };
}

/**
 * Creates a base RuntimeEntityDataSource from base config.
 */
function createDefaultRuntimeDataSource(ckTypeId?: string): RuntimeEntityDataSource {
  return {
    type: 'runtimeEntity',
    ckTypeId
  };
}

/**
 * Creates a default PersistentQueryDataSource.
 */
function createDefaultPersistentQueryDataSource(): PersistentQueryDataSource {
  return {
    type: 'persistentQuery',
    queryRtId: ''
  };
}

/**
 * Registers all built-in widget types with the registry.
 * Called during app initialization.
 */
function kpiDisplayFieldsFromResult(result: KpiConfigResult): Pick<KpiWidgetConfig, 'outputVariableName' | 'prefix' | 'suffix' | 'trend' | 'comparisonText' | 'decimalPlaces'> {
  return {
    outputVariableName: result.outputVariableName,
    prefix: result.prefix,
    suffix: result.suffix,
    trend: result.trend,
    comparisonText: result.comparisonText,
    decimalPlaces: result.decimalPlaces
  };
}

function withoutShowChange(widget: KpiWidgetConfig): KpiWidgetConfig {
  const copy = { ...widget };
  delete copy.showChange;
  delete copy.increaseIsGood;
  return copy;
}

function kpiDisplayFieldsFromPersisted(config: Record<string, unknown>): Pick<KpiWidgetConfig, 'prefix' | 'suffix' | 'icon' | 'trend' | 'comparisonText' | 'outputVariableName' | 'decimalPlaces'> {
  return {
    prefix: config['prefix'] as string | undefined,
    suffix: config['suffix'] as string | undefined,
    icon: config['icon'] as string | undefined,
    trend: config['trend'] as KpiWidgetConfig['trend'],
    comparisonText: config['comparisonText'] as string | undefined,
    outputVariableName: config['outputVariableName'] as string | undefined,
    decimalPlaces: normalizeKpiDecimalPlaces(config['decimalPlaces'])
  };
}

export function registerDefaultWidgets(registry: WidgetRegistryService): void {
  // Entity Card Widget
  registry.registerWidget<EntityCardWidgetConfig, EntityCardConfigResult>({
    type: 'entityCard',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.entityCardLabel,
    component: EntityCardWidgetComponent,
    configDialogComponent: EntityCardConfigDialogComponent,
    configDialogSize: { width: 700, height: 550, minWidth: 500, minHeight: 400 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.entityCardConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['runtimeEntity'],
    getInitialConfig: (widget) => {
      const ds = widget.dataSource;
      const isRuntime = ds.type === 'runtimeEntity';
      return {
        initialCkTypeId: isRuntime ? ds.ckTypeId : undefined,
        initialRtId: isRuntime ? ds.rtId : undefined,
        initialEntitySelectorId: isRuntime ? ds.entitySelectorId : undefined,
        initialHideEmptyAttributes: (widget as EntityCardWidgetConfig).hideEmptyAttributes ?? false
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      dataSource: {
        type: 'runtimeEntity',
        ckTypeId: result.ckTypeId || undefined,
        rtId: result.rtId || undefined,
        entitySelectorId: result.entitySelectorId || undefined,
        includeAssociations: true
      },
      hideEmptyAttributes: result.hideEmptyAttributes
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): EntityCardWidgetConfig => ({
      ...base,
      type: 'entityCard',
      rowSpan: 2,
      dataSource: createDefaultRuntimeDataSource(),
      showHeader: true,
      showAttributes: true,
      hideEmptyAttributes: false
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: EntityCardWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      dataSourceCkTypeId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.ckTypeId : undefined,
      dataSourceRtId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.rtId : undefined,
      config: {
        showHeader: widget.showHeader,
        showAttributes: widget.showAttributes,
        attributeFilter: widget.attributeFilter,
        hideEmptyAttributes: widget.hideEmptyAttributes,
        entitySelectorId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.entitySelectorId : undefined
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): EntityCardWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'entityCard',
        dataSource: {
          type: 'runtimeEntity',
          ckTypeId: data.dataSourceCkTypeId ?? undefined,
          rtId: data.dataSourceRtId ?? undefined,
          entitySelectorId: (config['entitySelectorId'] as string | undefined) || undefined
        },
        showHeader: (config['showHeader'] as boolean) ?? true,
        showAttributes: (config['showAttributes'] as boolean) ?? true,
        attributeFilter: config['attributeFilter'] as string[] | undefined,
        hideEmptyAttributes: (config['hideEmptyAttributes'] as boolean) ?? false
      };
    }
  });

  // KPI Widget
  registry.registerWidget<KpiWidgetConfig, KpiConfigResult>({
    type: 'kpi',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.kpiLabel,
    component: KpiWidgetComponent,
    configDialogComponent: KpiConfigDialogComponent,
    configDialogSize: { width: 750, height: 700, minWidth: 550, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.kpiConfigTitle,
    defaultSize: { colSpan: 1, rowSpan: 1 },
    supportedDataSources: ['runtimeEntity', 'persistentQuery', 'static'],
    getInitialConfig: (widget) => {
      const kpiWidget = widget as KpiWidgetConfig;
      const isPersistentQuery = kpiWidget.dataSource.type === 'persistentQuery';

      const isStatic = kpiWidget.dataSource.type === 'static';
      const isFormula = isStatic && kpiWidget.valueMode === 'formula';
      const dataSourceType = isPersistentQuery ? 'persistentQuery' : isFormula ? 'formula' : isStatic ? 'static' : 'runtimeEntity';

      return {
        initialWidgetId: kpiWidget.id,
        // Runtime entity fields
        initialCkTypeId: getDataSourceInfo(widget).ckTypeId,
        initialRtId: getDataSourceInfo(widget).rtId,
        initialValueAttribute: kpiWidget.valueAttribute,
        initialLabelAttribute: kpiWidget.labelAttribute,
        // Persistent query fields
        initialDataSourceType: dataSourceType,
        initialQueryRtId: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialTimeShift: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).timeShift : undefined,
        initialShowChange: isPersistentQuery && kpiWidget.showChange === true,
        initialIncreaseIsGood: kpiWidget.increaseIsGood !== false,
        initialEntitySelectorId: isPersistentQuery ? (kpiWidget.dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialQueryMode: kpiWidget.queryMode,
        initialQueryValueField: kpiWidget.queryValueField,
        initialQueryCategoryField: kpiWidget.queryCategoryField,
        initialQueryCategoryValue: kpiWidget.queryCategoryValue,
        // Static fields
        initialStaticValue: kpiWidget.staticValue,
        // Formula / output variable (AB#5364)
        initialFormula: kpiWidget.formula,
        initialOutputVariableName: kpiWidget.outputVariableName,
        // Display options
        initialPrefix: kpiWidget.prefix,
        initialSuffix: kpiWidget.suffix,
        initialTrend: kpiWidget.trend,
        initialComparisonText: kpiWidget.comparisonText,
        initialDecimalPlaces: normalizeKpiDecimalPlaces(kpiWidget.decimalPlaces),
        // Filters
        initialFilters: kpiWidget.filters
      };
    },
    applyConfigResult: (kpiWidget, result) => {
      // Convert filters from DTO to widget format
      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));
      const widget = withoutShowChange(kpiWidget);

      if (result.dataSourceType === 'formula') {
        return {
          ...widget,
          dataSource: { type: 'static' as const },
          valueMode: 'formula' as const,
          formula: result.formula,
          valueAttribute: '',
          staticValue: undefined,
          labelAttribute: undefined,
          queryMode: undefined,
          queryValueField: undefined,
          queryCategoryField: undefined,
          queryCategoryValue: undefined,
          ...kpiDisplayFieldsFromResult(result),
          filters: undefined
        };
      } else if (result.dataSourceType === 'static') {
        return {
          ...widget,
          valueMode: undefined,
          formula: undefined,
          dataSource: { type: 'static' as const },
          valueAttribute: '',
          staticValue: result.staticValue,
          labelAttribute: undefined,
          queryMode: undefined,
          queryValueField: undefined,
          queryCategoryField: undefined,
          queryCategoryValue: undefined,
          ...kpiDisplayFieldsFromResult(result),
          filters: undefined
        };
      } else if (result.dataSourceType === 'persistentQuery' && result.queryRtId) {
        // Create PersistentQueryDataSource
        const dataSource: PersistentQueryDataSource = {
          type: 'persistentQuery',
          queryRtId: result.queryRtId,
          queryName: result.queryName,
          queryFamily: result.queryFamily,
          ignoreTimeFilter: result.ignoreTimeFilter,
          ...(result.timeShift && { timeShift: result.timeShift }),
          entitySelectorId: result.entitySelectorId
        };

        return {
          ...widget,
          valueMode: undefined,
          formula: undefined,
          dataSource,
          valueAttribute: '',
          staticValue: undefined,
          queryMode: result.queryMode,
          queryValueField: result.queryValueField,
          queryCategoryField: result.queryCategoryField,
          queryCategoryValue: result.queryCategoryValue,
          ...kpiDisplayFieldsFromResult(result),
          ...(result.showChange && result.timeShift && { showChange: true as const }),
          ...(result.showChange && result.timeShift && result.increaseIsGood === false && { increaseIsGood: false as const }),
          filters
        };
      } else {
        // Create RuntimeEntityDataSource (default behavior)
        return {
          ...widget,
          valueMode: undefined,
          formula: undefined,
          dataSource: createDataSource(result, false),
          valueAttribute: result.valueAttribute,
          labelAttribute: result.labelAttribute,
          staticValue: undefined,
          queryMode: undefined,
          queryValueField: undefined,
          queryCategoryField: undefined,
          queryCategoryValue: undefined,
          ...kpiDisplayFieldsFromResult(result),
          filters
        };
      }
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): KpiWidgetConfig => ({
      ...base,
      type: 'kpi',
      colSpan: 1,
      dataSource: createDefaultRuntimeDataSource(),
      valueAttribute: '_count',
      icon: 'chart'
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: KpiWidgetConfig): WidgetPersistenceData => {
      const isPersistentQuery = widget.dataSource.type === 'persistentQuery';
      const isStatic = widget.dataSource.type === 'static';
      const dataSourceType = isPersistentQuery ? 'persistentQuery' : isStatic ? 'static' : 'runtimeEntity';
      return {
        dataSourceType,
        dataSourceCkTypeId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.ckTypeId : undefined,
        dataSourceRtId: isPersistentQuery
          ? (widget.dataSource as PersistentQueryDataSource).queryRtId
          : (widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.rtId : undefined),
        config: {
          valueAttribute: widget.valueAttribute,
          labelAttribute: widget.labelAttribute,
          prefix: widget.prefix,
          suffix: widget.suffix,
          icon: widget.icon,
          trend: widget.trend,
          comparisonText: widget.comparisonText,
          decimalPlaces: widget.decimalPlaces,
          ...(isPersistentQuery && widget.showChange === true && { showChange: true }),
          ...(isPersistentQuery && widget.showChange === true && widget.increaseIsGood === false && { increaseIsGood: false }),
          staticValue: widget.staticValue,
          valueMode: widget.valueMode,
          formula: widget.formula,
          outputVariableName: widget.outputVariableName,
          queryMode: widget.queryMode,
          queryValueField: widget.queryValueField,
          queryCategoryField: widget.queryCategoryField,
          queryCategoryValue: widget.queryCategoryValue,
          valueMultiplier: widget.valueMultiplier,
          filters: widget.filters,
          ...(isPersistentQuery && {
            queryName: (widget.dataSource as PersistentQueryDataSource).queryName,
            queryRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
            ...((widget.dataSource as PersistentQueryDataSource).queryFamily && {
              queryFamily: (widget.dataSource as PersistentQueryDataSource).queryFamily
            }),
            ...((widget.dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
              ignoreTimeFilter: true
            }),
            ...timeShiftConfig(widget.dataSource as PersistentQueryDataSource),
            ...((widget.dataSource as PersistentQueryDataSource).entitySelectorId && {
              entitySelectorId: (widget.dataSource as PersistentQueryDataSource).entitySelectorId
            })
          })
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): KpiWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config);

      if (dataSource.type === 'static') {
        return {
          ...base,
          rtId: data.rtId,
          type: 'kpi',
          dataSource,
          valueAttribute: '',
          staticValue: config['staticValue'] as string | undefined,
          valueMode: config['valueMode'] === 'formula' ? 'formula' : undefined,
          formula: config['formula'] as string | undefined,
          ...kpiDisplayFieldsFromPersisted(config)
        };
      }

      if (dataSource.type === 'persistentQuery') {
        return {
          ...base,
          rtId: data.rtId,
          type: 'kpi',
          dataSource,
          valueAttribute: (config['valueAttribute'] as string) ?? '',
          queryMode: config['queryMode'] as KpiWidgetConfig['queryMode'],
          queryValueField: config['queryValueField'] as string | undefined,
          queryCategoryField: config['queryCategoryField'] as string | undefined,
          queryCategoryValue: config['queryCategoryValue'] as string | undefined,
          valueMultiplier: config['valueMultiplier'] as number | undefined,
          ...kpiDisplayFieldsFromPersisted(config),
          ...(config['showChange'] === true && { showChange: true as const }),
          ...(config['showChange'] === true && config['increaseIsGood'] === false && { increaseIsGood: false as const }),
          filters: config['filters'] as WidgetFilterConfig[] | undefined
        };
      }

      return {
        ...base,
        rtId: data.rtId,
        type: 'kpi',
        dataSource: dataSource as RuntimeEntityDataSource,
        valueAttribute: (config['valueAttribute'] as string) ?? '_count',
        labelAttribute: config['labelAttribute'] as string | undefined,
        ...kpiDisplayFieldsFromPersisted(config),
        filters: config['filters'] as WidgetFilterConfig[] | undefined
      };
    }
  });

  // Entity with Associations Widget
  registry.registerWidget<EntityWithAssociationsWidgetConfig, AssociationsConfigResult>({
    type: 'entityWithAssociations',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.entityWithAssociationsLabel,
    component: EntityAssociationsWidgetComponent,
    configDialogComponent: AssociationsConfigDialogComponent,
    configDialogSize: { width: 750, height: 650, minWidth: 550, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.entityWithAssociationsConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 1 },
    supportedDataSources: ['runtimeEntity'],
    getInitialConfig: (widget) => {
      const assocWidget = widget as EntityWithAssociationsWidgetConfig;
      return {
        initialCkTypeId: getDataSourceInfo(widget).ckTypeId,
        initialRtId: getDataSourceInfo(widget).rtId,
        initialShowIncoming: assocWidget.showIncoming,
        initialShowOutgoing: assocWidget.showOutgoing,
        initialRoleFilter: assocWidget.roleFilter,
        initialDisplayMode: assocWidget.displayMode,
        initialEntityAttributePaths: assocWidget.entityAttributePaths,
        initialTargetAttributePaths: assocWidget.targetAttributePaths
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      dataSource: createDataSource(result, true),
      showIncoming: result.showIncoming,
      showOutgoing: result.showOutgoing,
      roleFilter: result.roleFilter,
      displayMode: result.displayMode,
      entityAttributePaths: result.entityAttributePaths,
      targetAttributePaths: result.targetAttributePaths
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): EntityWithAssociationsWidgetConfig => ({
      ...base,
      type: 'entityWithAssociations',
      dataSource: createDefaultRuntimeDataSource(),
      showIncoming: true,
      showOutgoing: true,
      maxAssociations: 5,
      roleFilter: [],
      displayMode: 'expandable'
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: EntityWithAssociationsWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      dataSourceCkTypeId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.ckTypeId : undefined,
      dataSourceRtId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.rtId : undefined,
      config: {
        showIncoming: widget.showIncoming,
        showOutgoing: widget.showOutgoing,
        maxAssociations: widget.maxAssociations,
        roleFilter: widget.roleFilter,
        displayMode: widget.displayMode,
        entityAttributePaths: widget.entityAttributePaths ?? [],
        targetAttributePaths: widget.targetAttributePaths ?? []
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): EntityWithAssociationsWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'entityWithAssociations',
        dataSource: {
          type: 'runtimeEntity',
          ckTypeId: data.dataSourceCkTypeId ?? undefined,
          rtId: data.dataSourceRtId ?? undefined
        },
        showIncoming: (config['showIncoming'] as boolean) ?? true,
        showOutgoing: (config['showOutgoing'] as boolean) ?? true,
        maxAssociations: (config['maxAssociations'] as number) ?? 5,
        roleFilter: config['roleFilter'] as string[] | undefined,
        displayMode: config['displayMode'] as EntityWithAssociationsWidgetConfig['displayMode'],
        entityAttributePaths: (config['entityAttributePaths'] as string[]) ?? [],
        targetAttributePaths: (config['targetAttributePaths'] as string[]) ?? []
      };
    }
  });

  // Table Widget
  registry.registerWidget<TableWidgetConfig, TableConfigResult>({
    type: 'table',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.tableLabel,
    component: TableWidgetComponent,
    configDialogComponent: TableConfigDialogComponent,
    configDialogSize: { width: 800, height: 700, minWidth: 600, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.tableConfigTitle,
    defaultSize: { colSpan: 4, rowSpan: 1 },
    supportedDataSources: ['runtimeEntity', 'persistentQuery'],
    getInitialConfig: (widget) => {
      const tableWidget = widget as TableWidgetConfig;
      const dataSource = tableWidget.dataSource;

      // Determine data source type
      const isPersistentQuery = dataSource.type === 'persistentQuery';

      return {
        initialDataSourceType: isPersistentQuery ? 'persistentQuery' : 'runtimeEntity',
        initialCkTypeId: dataSource.type === 'runtimeEntity' ? dataSource.ckTypeId : undefined,
        initialColumns: tableWidget.columns,
        initialSorting: tableWidget.sorting,
        initialFilters: tableWidget.filters,
        initialPageSize: tableWidget.pageSize,
        initialSortable: tableWidget.sortable,
        initialQueryRtId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialTimeShift: isPersistentQuery ? (dataSource as PersistentQueryDataSource).timeShift : undefined,
        initialEntitySelectorId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialRowAction: tableWidget.rowAction,
        initialValueMarkers: tableWidget.valueMarkers
      };
    },
    applyConfigResult: (widget, result) => {
      // Row action and value markers (AB#7728) replace the previous ones; absent = removed.
      const { rowAction: _oldRowAction, valueMarkers: _oldValueMarkers, ...baseWidget } = widget as TableWidgetConfig;
      const rowExtras = {
        ...(result.rowAction ? { rowAction: result.rowAction } : {}),
        ...(result.valueMarkers?.length ? { valueMarkers: result.valueMarkers } : {})
      };
      if (result.dataSourceType === 'persistentQuery' && result.queryRtId) {
        // Create PersistentQueryDataSource
        const dataSource: PersistentQueryDataSource = {
          type: 'persistentQuery',
          queryRtId: result.queryRtId,
          queryName: result.queryName,
          queryFamily: result.queryFamily,
          ignoreTimeFilter: result.ignoreTimeFilter,
          ...(result.timeShift && { timeShift: result.timeShift }),
          entitySelectorId: result.entitySelectorId
        };

        // Convert filters from DTO to widget format
        const filters = result.filters?.map(f => ({
          attributePath: f.attributePath,
          operator: String(f.operator),
          comparisonValue: f.comparisonValue
        }));

        return {
          ...baseWidget,
          dataSource,
          // Explicit columns the dialog kept (same query, AB#7655); [] = derived from the query at runtime
          columns: result.columns ?? [],
          sorting: [],
          filters,
          pageSize: result.pageSize,
          sortable: result.sortable,
          ...rowExtras
        };
      } else {
        // Create RuntimeEntityDataSource (default behavior)
        // Convert sorting to our model format (simple JSON-compatible types)
        const sorting = result.sorting.map(s => ({
          attributePath: s.attributePath,
          sortOrder: String(s.sortOrder)
        }));

        // Convert filters to our model format (simple JSON-compatible types)
        const filters = result.filters.map(f => ({
          attributePath: f.attributePath,
          operator: String(f.operator),
          comparisonValue: f.comparisonValue
        }));

        return {
          ...baseWidget,
          dataSource: createDataSource(result, false),
          columns: result.columns,
          sorting,
          filters,
          pageSize: result.pageSize,
          sortable: result.sortable,
          ...rowExtras
        };
      }
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): TableWidgetConfig => ({
      ...base,
      type: 'table',
      colSpan: 4,
      dataSource: createDefaultRuntimeDataSource(),
      columns: [],
      sortable: true
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: TableWidgetConfig): WidgetPersistenceData => {
      const isPersistentQuery = widget.dataSource.type === 'persistentQuery';
      const queryDataSource = isPersistentQuery ? widget.dataSource as PersistentQueryDataSource : null;
      return {
        dataSourceType: isPersistentQuery ? 'persistentQuery' : 'runtimeEntity',
        dataSourceCkTypeId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.ckTypeId : undefined,
        dataSourceRtId: isPersistentQuery
          ? queryDataSource!.queryRtId
          : (widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.rtId : undefined),
        config: {
          columns: widget.columns,
          sorting: widget.sorting,
          filters: widget.filters,
          pageSize: widget.pageSize,
          sortable: widget.sortable,
          ...(widget.rowAction?.label && { rowAction: { label: widget.rowAction.label, ...(widget.rowAction.labels !== undefined && { labels: widget.rowAction.labels }) } }),
          ...(widget.valueMarkers?.length && { valueMarkers: widget.valueMarkers }),
          ...(widget.labelFields?.length && { labelFields: widget.labelFields }),
          ...(queryDataSource && {
            queryName: queryDataSource.queryName,
            queryRtId: queryDataSource.queryRtId,
            ...(queryDataSource.queryFamily && { queryFamily: queryDataSource.queryFamily }),
            ...(queryDataSource.ignoreTimeFilter && { ignoreTimeFilter: true }),
            ...timeShiftConfig(queryDataSource),
            ...(queryDataSource.entitySelectorId && { entitySelectorId: queryDataSource.entitySelectorId })
          })
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): TableWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config);

      return {
        ...base,
        rtId: data.rtId,
        type: 'table',
        dataSource,
        columns: (config['columns'] as TableWidgetConfig['columns']) ?? [],
        sorting: config['sorting'] as TableWidgetConfig['sorting'],
        filters: config['filters'] as TableWidgetConfig['filters'],
        pageSize: config['pageSize'] as number | undefined,
        sortable: (config['sortable'] as boolean) ?? true,
        ...parseTableRowExtras(config)
      };
    }
  });

  // Gauge Widget
  registry.registerWidget<GaugeWidgetConfig, GaugeConfigResult>({
    type: 'gauge',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.gaugeLabel,
    component: GaugeWidgetComponent,
    configDialogComponent: GaugeConfigDialogComponent,
    configDialogSize: { width: 750, height: 700, minWidth: 550, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.gaugeConfigTitle,
    defaultSize: { colSpan: 1, rowSpan: 1 },
    supportedDataSources: ['runtimeEntity', 'persistentQuery', 'static'],
    getInitialConfig: (widget) => {
      const gaugeWidget = widget as GaugeWidgetConfig;
      const isPersistentQuery = gaugeWidget.dataSource.type === 'persistentQuery';
      const isFormula = gaugeWidget.dataSource.type === 'static' && gaugeWidget.valueMode === 'formula';

      return {
        initialWidgetId: gaugeWidget.id,
        // Runtime entity fields
        initialCkTypeId: getDataSourceInfo(widget).ckTypeId,
        initialRtId: getDataSourceInfo(widget).rtId,
        initialValueAttribute: gaugeWidget.valueAttribute,
        initialLabelAttribute: gaugeWidget.labelAttribute,
        // Persistent query fields
        initialDataSourceType: isPersistentQuery ? 'persistentQuery' : isFormula ? 'formula' : 'runtimeEntity',
        initialQueryRtId: isPersistentQuery ? (gaugeWidget.dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (gaugeWidget.dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (gaugeWidget.dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (gaugeWidget.dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialEntitySelectorId: isPersistentQuery ? (gaugeWidget.dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialQueryMode: gaugeWidget.queryMode,
        initialQueryValueField: gaugeWidget.queryValueField,
        initialQueryCategoryField: gaugeWidget.queryCategoryField,
        initialQueryCategoryValue: gaugeWidget.queryCategoryValue,
        // Formula (AB#7950)
        initialFormula: gaugeWidget.formula,
        // Gauge options
        initialGaugeType: gaugeWidget.gaugeType,
        initialMin: gaugeWidget.min,
        initialMax: gaugeWidget.max,
        initialRanges: gaugeWidget.ranges,
        initialShowLabel: gaugeWidget.showLabel,
        initialPrefix: gaugeWidget.prefix,
        initialSuffix: gaugeWidget.suffix,
        initialReverse: gaugeWidget.reverse,
        // Filters
        initialFilters: gaugeWidget.filters
      };
    },
    applyConfigResult: (widget, result) => {
      // Convert filters from DTO to widget format
      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));

      if (result.dataSourceType === 'formula') {
        return {
          ...widget,
          dataSource: { type: 'static' as const },
          valueMode: 'formula' as const,
          formula: result.formula,
          valueAttribute: '',
          labelAttribute: undefined,
          queryMode: undefined,
          queryValueField: undefined,
          queryCategoryField: undefined,
          queryCategoryValue: undefined,
          gaugeType: result.gaugeType,
          min: result.min,
          max: result.max,
          ranges: result.ranges,
          showLabel: result.showLabel,
          prefix: result.prefix,
          suffix: result.suffix,
          reverse: result.reverse,
          filters: undefined
        };
      } else if (result.dataSourceType === 'persistentQuery' && result.queryRtId) {
        // Create PersistentQueryDataSource
        const dataSource: PersistentQueryDataSource = {
          type: 'persistentQuery',
          queryRtId: result.queryRtId,
          queryName: result.queryName,
          queryFamily: result.queryFamily,
          ignoreTimeFilter: result.ignoreTimeFilter,
          entitySelectorId: result.entitySelectorId
        };

        return {
          ...widget,
          valueMode: undefined,
          formula: undefined,
          dataSource,
          valueAttribute: '', // Not used for persistent queries
          queryMode: result.queryMode,
          queryValueField: result.queryValueField,
          queryCategoryField: result.queryCategoryField,
          queryCategoryValue: result.queryCategoryValue,
          gaugeType: result.gaugeType,
          min: result.min,
          max: result.max,
          ranges: result.ranges,
          showLabel: result.showLabel,
          prefix: result.prefix,
          suffix: result.suffix,
          reverse: result.reverse,
          filters
        };
      } else {
        // Create RuntimeEntityDataSource (default behavior)
        return {
          ...widget,
          valueMode: undefined,
          formula: undefined,
          dataSource: createDataSource(result, false),
          gaugeType: result.gaugeType,
          valueAttribute: result.valueAttribute,
          labelAttribute: result.labelAttribute,
          queryMode: undefined,
          queryValueField: undefined,
          queryCategoryField: undefined,
          queryCategoryValue: undefined,
          min: result.min,
          max: result.max,
          ranges: result.ranges,
          showLabel: result.showLabel,
          prefix: result.prefix,
          suffix: result.suffix,
          reverse: result.reverse,
          filters
        };
      }
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): GaugeWidgetConfig => ({
      ...base,
      type: 'gauge',
      dataSource: createDefaultRuntimeDataSource(),
      gaugeType: 'arc',
      valueAttribute: '',
      min: 0,
      max: 100,
      showLabel: true
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: GaugeWidgetConfig): WidgetPersistenceData => {
      const isPersistentQuery = widget.dataSource.type === 'persistentQuery';
      // Only a formula gauge is stored as 'static' (AB#7950); every other gauge keeps its encoding.
      const isFormula = widget.dataSource.type === 'static' && widget.valueMode === 'formula';
      return {
        dataSourceType: isPersistentQuery ? 'persistentQuery' : isFormula ? 'static' : 'runtimeEntity',
        dataSourceCkTypeId: widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.ckTypeId : undefined,
        dataSourceRtId: isPersistentQuery
          ? (widget.dataSource as PersistentQueryDataSource).queryRtId
          : (widget.dataSource.type === 'runtimeEntity' ? widget.dataSource.rtId : undefined),
        config: {
          gaugeType: widget.gaugeType,
          valueAttribute: widget.valueAttribute,
          labelAttribute: widget.labelAttribute,
          min: widget.min,
          max: widget.max,
          ranges: widget.ranges,
          showLabel: widget.showLabel,
          prefix: widget.prefix,
          suffix: widget.suffix,
          reverse: widget.reverse,
          queryMode: widget.queryMode,
          queryValueField: widget.queryValueField,
          queryCategoryField: widget.queryCategoryField,
          queryCategoryValue: widget.queryCategoryValue,
          filters: widget.filters,
          ...(isFormula && {
            valueMode: 'formula',
            formula: widget.formula
          }),
          ...(isPersistentQuery && {
            queryName: (widget.dataSource as PersistentQueryDataSource).queryName,
            queryRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
            ...((widget.dataSource as PersistentQueryDataSource).queryFamily && {
              queryFamily: (widget.dataSource as PersistentQueryDataSource).queryFamily
            }),
            ...((widget.dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
              ignoreTimeFilter: true
            }),
            ...timeShiftConfig(widget.dataSource as PersistentQueryDataSource),
            ...((widget.dataSource as PersistentQueryDataSource).entitySelectorId && {
              entitySelectorId: (widget.dataSource as PersistentQueryDataSource).entitySelectorId
            })
          })
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): GaugeWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config);

      if (dataSource.type === 'static') {
        // Formula gauge (AB#7950): the only gauge persisted with a static data source
        return {
          ...base,
          rtId: data.rtId,
          type: 'gauge',
          dataSource,
          valueMode: config['valueMode'] === 'formula' ? 'formula' : undefined,
          formula: config['formula'] as string | undefined,
          gaugeType: (config['gaugeType'] as GaugeWidgetConfig['gaugeType']) ?? 'arc',
          valueAttribute: '',
          min: (config['min'] as number) ?? 0,
          max: (config['max'] as number) ?? 100,
          ranges: config['ranges'] as GaugeWidgetConfig['ranges'],
          showLabel: (config['showLabel'] as boolean) ?? true,
          prefix: config['prefix'] as string | undefined,
          suffix: config['suffix'] as string | undefined,
          reverse: config['reverse'] as boolean | undefined
        };
      }

      if (dataSource.type === 'persistentQuery') {
        return {
          ...base,
          rtId: data.rtId,
          type: 'gauge',
          dataSource,
          gaugeType: (config['gaugeType'] as GaugeWidgetConfig['gaugeType']) ?? 'arc',
          valueAttribute: (config['valueAttribute'] as string) ?? '',
          queryMode: config['queryMode'] as GaugeWidgetConfig['queryMode'],
          queryValueField: config['queryValueField'] as string | undefined,
          queryCategoryField: config['queryCategoryField'] as string | undefined,
          queryCategoryValue: config['queryCategoryValue'] as string | undefined,
          min: (config['min'] as number) ?? 0,
          max: (config['max'] as number) ?? 100,
          ranges: config['ranges'] as GaugeWidgetConfig['ranges'],
          showLabel: (config['showLabel'] as boolean) ?? true,
          prefix: config['prefix'] as string | undefined,
          suffix: config['suffix'] as string | undefined,
          reverse: config['reverse'] as boolean | undefined,
          filters: config['filters'] as WidgetFilterConfig[] | undefined
        };
      }

      return {
        ...base,
        rtId: data.rtId,
        type: 'gauge',
        dataSource: dataSource as RuntimeEntityDataSource,
        gaugeType: (config['gaugeType'] as GaugeWidgetConfig['gaugeType']) ?? 'arc',
        valueAttribute: (config['valueAttribute'] as string) ?? '',
        labelAttribute: config['labelAttribute'] as string | undefined,
        min: (config['min'] as number) ?? 0,
        max: (config['max'] as number) ?? 100,
        ranges: config['ranges'] as GaugeWidgetConfig['ranges'],
        showLabel: (config['showLabel'] as boolean) ?? true,
        prefix: config['prefix'] as string | undefined,
        suffix: config['suffix'] as string | undefined,
        reverse: config['reverse'] as boolean | undefined,
        filters: config['filters'] as WidgetFilterConfig[] | undefined
      };
    }
  });

  // Pie Chart Widget
  registry.registerWidget<PieChartWidgetConfig, PieChartConfigResult>({
    type: 'pieChart',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.pieChartLabel,
    component: PieChartWidgetComponent,
    configDialogComponent: PieChartConfigDialogComponent,
    configDialogSize: { width: 700, height: 650, minWidth: 550, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.pieChartConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['persistentQuery', 'constructionKitQuery'],
    getInitialConfig: (widget) => {
      const pieWidget = widget as PieChartWidgetConfig;
      const dataSource = pieWidget.dataSource;
      const isPersistentQuery = dataSource.type === 'persistentQuery';
      const isCkQuery = dataSource.type === 'constructionKitQuery';

      return {
        initialDataSourceType: dataSource.type,
        initialQueryRtId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialTimeShift: isPersistentQuery ? (dataSource as PersistentQueryDataSource).timeShift : undefined,
        initialEntitySelectorId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialCkQueryTarget: isCkQuery ? (dataSource as ConstructionKitQueryDataSource).queryTarget : undefined,
        initialCkGroupBy: isCkQuery ? (dataSource as ConstructionKitQueryDataSource).groupBy : undefined,
        initialChartType: pieWidget.chartType,
        initialCategoryField: pieWidget.categoryField,
        initialValueField: pieWidget.valueField,
        initialShowLabels: pieWidget.showLabels,
        initialShowLegend: pieWidget.showLegend,
        initialLegendPosition: pieWidget.legendPosition,
        initialFilters: pieWidget.filters,
        initialCategoryColors: pieWidget.categoryColors,
        initialCategoryLabels: pieWidget.categoryLabels,
        initialLabelPosition: pieWidget.labelPosition,
        initialHideLabelsBelowPercent: pieWidget.hideLabelsBelowPercent
      };
    },
    applyConfigResult: (widget, result) => {
      let dataSource: DataSource;

      // Convert filters from DTO to widget format
      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));

      if (result.dataSourceType === 'constructionKitQuery') {
        dataSource = {
          type: 'constructionKitQuery',
          queryTarget: result.ckQueryTarget ?? 'models',
          groupBy: result.ckGroupBy,
          categoryField: result.categoryField,
          valueField: result.valueField
        } as ConstructionKitQueryDataSource;
      } else {
        dataSource = {
          type: 'persistentQuery',
          queryRtId: result.queryRtId ?? '',
          queryName: result.queryName,
          queryFamily: result.queryFamily,
          ignoreTimeFilter: result.ignoreTimeFilter,
          ...(result.timeShift && { timeShift: result.timeShift }),
          entitySelectorId: result.entitySelectorId
        } as PersistentQueryDataSource;
      }

      return {
        ...widget,
        dataSource,
        chartType: result.chartType,
        categoryField: result.categoryField,
        valueField: result.valueField,
        showLabels: result.showLabels,
        showLegend: result.showLegend,
        legendPosition: result.legendPosition,
        filters,
        categoryColors: result.categoryColors,
        categoryLabels: withPerLanguageValueLabels(result.categoryLabels, widget.categoryLabels),
        labelPosition: result.labelPosition,
        hideLabelsBelowPercent: result.hideLabelsBelowPercent
      };
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): PieChartWidgetConfig => ({
      ...base,
      type: 'pieChart',
      colSpan: 2,
      rowSpan: 2,
      dataSource: createDefaultPersistentQueryDataSource(),
      chartType: 'pie',
      categoryField: '',
      valueField: '',
      showLabels: false,
      showLegend: true,
      legendPosition: 'right'
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: PieChartWidgetConfig): WidgetPersistenceData => {
      const dataSource = widget.dataSource;

      if (dataSource.type === 'constructionKitQuery') {
        const ckDataSource = dataSource as ConstructionKitQueryDataSource;
        return {
          dataSourceType: 'constructionKitQuery',
          config: {
            chartType: widget.chartType,
            categoryField: widget.categoryField,
            valueField: widget.valueField,
            showLabels: widget.showLabels,
            showLegend: widget.showLegend,
            legendPosition: widget.legendPosition,
            ckQueryTarget: ckDataSource.queryTarget,
            ckGroupBy: ckDataSource.groupBy,
            filters: widget.filters,
            ...pieChartPresentationConfig(widget)
          }
        };
      }

      // Default: persistentQuery
      return {
        dataSourceType: 'persistentQuery',
        dataSourceRtId: (dataSource as PersistentQueryDataSource).queryRtId,
        config: {
          chartType: widget.chartType,
          categoryField: widget.categoryField,
          valueField: widget.valueField,
          showLabels: widget.showLabels,
          showLegend: widget.showLegend,
          legendPosition: widget.legendPosition,
          queryName: (dataSource as PersistentQueryDataSource).queryName,
          queryRtId: (dataSource as PersistentQueryDataSource).queryRtId,
          ...((dataSource as PersistentQueryDataSource).queryFamily && {
            queryFamily: (dataSource as PersistentQueryDataSource).queryFamily
          }),
          ...((dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
            ignoreTimeFilter: true
          }),
          ...timeShiftConfig(dataSource as PersistentQueryDataSource),
          ...((dataSource as PersistentQueryDataSource).entitySelectorId && {
            entitySelectorId: (dataSource as PersistentQueryDataSource).entitySelectorId
          }),
          filters: widget.filters,
          ...pieChartPresentationConfig(widget)
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): PieChartWidgetConfig => {
      const config = parseConfig(data);

      // Handle constructionKitQuery data source
      if (data.dataSourceType === 'constructionKitQuery') {
        return {
          ...base,
          rtId: data.rtId,
          type: 'pieChart',
          dataSource: {
            type: 'constructionKitQuery',
            queryTarget: (config['ckQueryTarget'] as ConstructionKitQueryDataSource['queryTarget']) ?? 'models',
            groupBy: config['ckGroupBy'] as string | undefined
          },
          chartType: (config['chartType'] as PieChartWidgetConfig['chartType']) ?? 'pie',
          categoryField: (config['categoryField'] as string) ?? '',
          valueField: (config['valueField'] as string) ?? '',
          showLabels: (config['showLabels'] as boolean) ?? false,
          showLegend: (config['showLegend'] as boolean) ?? true,
          legendPosition: (config['legendPosition'] as PieChartWidgetConfig['legendPosition']) ?? 'right',
          filters: config['filters'] as WidgetFilterConfig[] | undefined,
          ...readPieChartPresentationConfig(config)
        };
      }

      // Default: persistentQuery
      const dataSource = buildDataSourceFromPersisted(data, config) as PersistentQueryDataSource;

      return {
        ...base,
        rtId: data.rtId,
        type: 'pieChart',
        dataSource,
        chartType: (config['chartType'] as PieChartWidgetConfig['chartType']) ?? 'pie',
        categoryField: (config['categoryField'] as string) ?? '',
        valueField: (config['valueField'] as string) ?? '',
        showLabels: (config['showLabels'] as boolean) ?? false,
        showLegend: (config['showLegend'] as boolean) ?? true,
        legendPosition: (config['legendPosition'] as PieChartWidgetConfig['legendPosition']) ?? 'right',
        filters: config['filters'] as WidgetFilterConfig[] | undefined,
        ...readPieChartPresentationConfig(config)
      };
    }
  });

  // Bar Chart Widget
  registry.registerWidget<BarChartWidgetConfig, BarChartConfigResult>({
    type: 'barChart',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.barChartLabel,
    component: BarChartWidgetComponent,
    configDialogComponent: BarChartConfigDialogComponent,
    configDialogSize: { width: 750, height: 650, minWidth: 550, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.barChartConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['persistentQuery'],
    getInitialConfig: (widget) => {
      const barWidget = widget as BarChartWidgetConfig;
      const dataSource = barWidget.dataSource;
      const isPersistentQuery = dataSource.type === 'persistentQuery';

      return {
        initialQueryRtId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialTimeShift: isPersistentQuery ? (dataSource as PersistentQueryDataSource).timeShift : undefined,
        initialEntitySelectorId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialChartType: barWidget.chartType,
        initialCategoryField: barWidget.categoryField,
        initialSeries: barWidget.series,
        initialSeriesGroupField: barWidget.seriesGroupField,
        initialValueField: barWidget.valueField,
        initialShowLegend: barWidget.showLegend,
        initialLegendPosition: barWidget.legendPosition,
        initialShowDataLabels: barWidget.showDataLabels,
        initialColorThresholds: barWidget.colorThresholds,
        initialDefaultBarColor: barWidget.defaultBarColor,
        initialFilters: barWidget.filters,
        initialAdditionalSeries: barWidget.additionalSeries,
        initialPrimarySeries: barWidget.primarySeries,
        initialCategoryLabels: barWidget.categoryLabels,
        initialSeriesLabels: barWidget.seriesLabels
      };
    },
    applyConfigResult: (widget, result) => {
      const dataSource: PersistentQueryDataSource = {
        type: 'persistentQuery',
        queryRtId: result.queryRtId,
        queryName: result.queryName,
        queryFamily: result.queryFamily,
        ignoreTimeFilter: result.ignoreTimeFilter,
        ...(result.timeShift && { timeShift: result.timeShift }),
        entitySelectorId: result.entitySelectorId
      };

      // Convert filters from DTO to widget format
      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));

      return {
        ...widget,
        dataSource,
        chartType: result.chartType,
        categoryField: result.categoryField,
        series: result.series,
        seriesGroupField: result.seriesGroupField,
        valueField: result.valueField,
        showLegend: result.showLegend,
        legendPosition: result.legendPosition,
        showDataLabels: result.showDataLabels,
        colorThresholds: result.colorThresholds,
        defaultBarColor: result.defaultBarColor,
        filters,
        additionalSeries: result.additionalSeries?.length ? result.additionalSeries : undefined,
        primarySeries: barPrimaryOrUndefined(result.primarySeries),
        categoryLabels: withPerLanguageValueLabels(result.categoryLabels, widget.categoryLabels),
        seriesLabels: withPerLanguageValueLabels(result.seriesLabels, widget.seriesLabels)
      } as BarChartWidgetConfig;
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): BarChartWidgetConfig => ({
      ...base,
      type: 'barChart',
      colSpan: 2,
      rowSpan: 2,
      dataSource: createDefaultPersistentQueryDataSource(),
      chartType: 'column',
      categoryField: '',
      series: [],
      showLegend: true,
      legendPosition: 'right',
      showDataLabels: false
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: BarChartWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'persistentQuery',
      dataSourceRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
      config: {
        chartType: widget.chartType,
        categoryField: widget.categoryField,
        series: widget.series,
        seriesGroupField: widget.seriesGroupField,
        valueField: widget.valueField,
        showLegend: widget.showLegend,
        legendPosition: widget.legendPosition,
        showDataLabels: widget.showDataLabels,
        dataLabelSuffix: widget.dataLabelSuffix,
        valueScale: widget.valueScale,
        colorThresholds: widget.colorThresholds,
        defaultBarColor: widget.defaultBarColor,
        // AB#7953: written only when set, so a single-query bar chart encodes exactly as before.
        ...(widget.additionalSeries?.length && { additionalSeries: widget.additionalSeries }),
        ...(barPrimaryOrUndefined(widget.primarySeries) && { primarySeries: barPrimaryOrUndefined(widget.primarySeries) }),
        ...chartValueLabelsConfig('categoryLabels', widget.categoryLabels),
        ...chartValueLabelsConfig('seriesLabels', widget.seriesLabels),
        queryName: (widget.dataSource as PersistentQueryDataSource).queryName,
        queryRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
        ...((widget.dataSource as PersistentQueryDataSource).queryFamily && {
          queryFamily: (widget.dataSource as PersistentQueryDataSource).queryFamily
        }),
        ...((widget.dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
          ignoreTimeFilter: true
        }),
        ...timeShiftConfig(widget.dataSource as PersistentQueryDataSource),
        ...((widget.dataSource as PersistentQueryDataSource).entitySelectorId && {
          entitySelectorId: (widget.dataSource as PersistentQueryDataSource).entitySelectorId
        }),
        filters: widget.filters
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): BarChartWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config) as PersistentQueryDataSource;

      return {
        ...base,
        rtId: data.rtId,
        type: 'barChart',
        dataSource,
        chartType: (config['chartType'] as BarChartWidgetConfig['chartType']) ?? 'column',
        categoryField: (config['categoryField'] as string) ?? '',
        series: (config['series'] as BarChartWidgetConfig['series']) ?? [],
        seriesGroupField: config['seriesGroupField'] as string | undefined,
        valueField: config['valueField'] as string | undefined,
        showLegend: (config['showLegend'] as boolean) ?? true,
        legendPosition: (config['legendPosition'] as BarChartWidgetConfig['legendPosition']) ?? 'right',
        showDataLabels: (config['showDataLabels'] as boolean) ?? false,
        dataLabelSuffix: config['dataLabelSuffix'] as string | undefined,
        valueScale: config['valueScale'] as number | undefined,
        colorThresholds: config['colorThresholds'] as BarChartWidgetConfig['colorThresholds'],
        defaultBarColor: config['defaultBarColor'] as string | undefined,
        filters: config['filters'] as WidgetFilterConfig[] | undefined,
        ...chartValueLabelsConfig('categoryLabels', config['categoryLabels']),
        ...chartValueLabelsConfig('seriesLabels', config['seriesLabels']),
        ...barChartSeriesFromPersisted(config)
      };
    }
  });

  // Line Chart Widget
  registry.registerWidget<LineChartWidgetConfig, LineChartConfigResult>({
    type: 'lineChart',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.lineChartLabel,
    component: LineChartWidgetComponent,
    configDialogComponent: LineChartConfigDialogComponent,
    configDialogSize: { width: 750, height: 650, minWidth: 550, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.lineChartConfigTitle,
    defaultSize: { colSpan: 3, rowSpan: 2 },
    supportedDataSources: ['persistentQuery'],
    getInitialConfig: (widget) => {
      const lineWidget = widget as LineChartWidgetConfig;
      const dataSource = lineWidget.dataSource;
      const isPersistentQuery = dataSource.type === 'persistentQuery';

      return {
        initialQueryRtId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialTimeShift: isPersistentQuery ? (dataSource as PersistentQueryDataSource).timeShift : undefined,
        initialEntitySelectorId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialResolutionAware: isPersistentQuery ? (dataSource as PersistentQueryDataSource).resolutionAware : undefined,
        initialRequiredAggregation: isPersistentQuery ? (dataSource as PersistentQueryDataSource).requiredAggregation : undefined,
        initialChartType: lineWidget.chartType,
        initialCategoryField: lineWidget.categoryField,
        initialSeriesGroupField: lineWidget.seriesGroupField,
        initialValueField: lineWidget.valueField,
        initialUnitField: lineWidget.unitField,
        initialShowLegend: lineWidget.showLegend,
        initialLegendPosition: lineWidget.legendPosition,
        initialShowMarkers: lineWidget.showMarkers,
        initialShowDataBadge: lineWidget.showDataBadge,
        initialReferenceLines: lineWidget.referenceLines,
        initialFilters: lineWidget.filters,
        initialAdditionalSeries: lineWidget.additionalSeries,
        initialStacked: lineWidget.stacked,
        initialPrimarySeries: lineWidget.primarySeries,
        initialBucketMinutes: lineWidget.bucketMinutes,
        initialExcludedSeriesGroupValues: lineWidget.excludedSeriesGroupValues,
        initialSeriesLabels: lineWidget.seriesLabels
      };
    },
    applyConfigResult: (widget, result) => {
      // The config dialog does not surface aggregateSeriesByGroup; carry it over from the existing
      // data source so a dialog edit never silently drops the seed-level flag.
      const existing = widget.dataSource as PersistentQueryDataSource;
      const dataSource: PersistentQueryDataSource = {
        type: 'persistentQuery',
        queryRtId: result.queryRtId,
        queryName: result.queryName,
        queryFamily: result.queryFamily,
        ignoreTimeFilter: result.ignoreTimeFilter,
        ...(result.timeShift && { timeShift: result.timeShift }),
        entitySelectorId: result.entitySelectorId,
        resolutionAware: result.resolutionAware,
        requiredAggregation: result.requiredAggregation,
        aggregateSeriesByGroup: existing.aggregateSeriesByGroup
      };

      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));

      return {
        ...widget,
        dataSource,
        chartType: result.chartType,
        categoryField: result.categoryField,
        seriesGroupField: result.seriesGroupField,
        valueField: result.valueField,
        unitField: result.unitField,
        showLegend: result.showLegend,
        legendPosition: result.legendPosition,
        showMarkers: result.showMarkers,
        showDataBadge: result.showDataBadge,
        referenceLines: result.referenceLines,
        filters,
        additionalSeries: result.additionalSeries?.length ? result.additionalSeries : undefined,
        stacked: result.stacked || undefined,
        primarySeries: displayOptionsOrUndefined(result.primarySeries),
        bucketMinutes: bucketMinutesOrUndefined(result.bucketMinutes),
        excludedSeriesGroupValues: excludedSeriesGroupValuesOrUndefined(result.excludedSeriesGroupValues),
        seriesLabels: withPerLanguageValueLabels(result.seriesLabels, widget.seriesLabels)
      } as LineChartWidgetConfig;
    },

    createDefaultConfig: (base: BaseWidgetConfig): LineChartWidgetConfig => ({
      ...base,
      type: 'lineChart',
      colSpan: 3,
      rowSpan: 2,
      dataSource: createDefaultPersistentQueryDataSource(),
      chartType: 'line',
      categoryField: '',
      seriesGroupField: '',
      valueField: '',
      showLegend: true,
      legendPosition: 'right',
      showMarkers: false
    }),

    toPersistedConfig: (widget: LineChartWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'persistentQuery',
      dataSourceRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
      config: {
        chartType: widget.chartType,
        categoryField: widget.categoryField,
        seriesGroupField: widget.seriesGroupField,
        valueField: widget.valueField,
        unitField: widget.unitField,
        showLegend: widget.showLegend,
        legendPosition: widget.legendPosition,
        showMarkers: widget.showMarkers,
        showDataBadge: widget.showDataBadge,
        referenceLines: widget.referenceLines,
        queryName: (widget.dataSource as PersistentQueryDataSource).queryName,
        queryRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
        ...((widget.dataSource as PersistentQueryDataSource).queryFamily && {
          queryFamily: (widget.dataSource as PersistentQueryDataSource).queryFamily
        }),
        ...((widget.dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
          ignoreTimeFilter: true
        }),
        ...timeShiftConfig(widget.dataSource as PersistentQueryDataSource),
        ...((widget.dataSource as PersistentQueryDataSource).entitySelectorId && {
          entitySelectorId: (widget.dataSource as PersistentQueryDataSource).entitySelectorId
        }),
        ...((widget.dataSource as PersistentQueryDataSource).resolutionAware && {
          resolutionAware: true
        }),
        ...((widget.dataSource as PersistentQueryDataSource).requiredAggregation && {
          requiredAggregation: (widget.dataSource as PersistentQueryDataSource).requiredAggregation
        }),
        ...((widget.dataSource as PersistentQueryDataSource).aggregateSeriesByGroup && {
          aggregateSeriesByGroup: true
        }),
        filters: widget.filters,
        // AB#7951: written only when set, so a single-query chart encodes exactly as before.
        ...(widget.additionalSeries?.length && { additionalSeries: widget.additionalSeries }),
        ...(widget.stacked && { stacked: true }),
        // AB#7952: written only when a primary display option is not default.
        ...(displayOptionsOrUndefined(widget.primarySeries) && { primarySeries: displayOptionsOrUndefined(widget.primarySeries) }),
        // AB#8046: written only when a fixed bucket size is set.
        ...(bucketMinutesOrUndefined(widget.bucketMinutes) && { bucketMinutes: bucketMinutesOrUndefined(widget.bucketMinutes) }),
        ...(excludedSeriesGroupValuesOrUndefined(widget.excludedSeriesGroupValues) && {
          excludedSeriesGroupValues: excludedSeriesGroupValuesOrUndefined(widget.excludedSeriesGroupValues)
        }),
        ...chartValueLabelsConfig('seriesLabels', widget.seriesLabels),
        ...(widget.valueAxisTitle && { valueAxisTitle: widget.valueAxisTitle })
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): LineChartWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config) as PersistentQueryDataSource;

      return {
        ...base,
        rtId: data.rtId,
        type: 'lineChart',
        dataSource,
        chartType: (config['chartType'] as LineChartWidgetConfig['chartType']) ?? 'line',
        categoryField: (config['categoryField'] as string) ?? '',
        seriesGroupField: (config['seriesGroupField'] as string) ?? '',
        valueField: (config['valueField'] as string) ?? '',
        unitField: config['unitField'] as string | undefined,
        showLegend: (config['showLegend'] as boolean) ?? true,
        legendPosition: (config['legendPosition'] as LineChartWidgetConfig['legendPosition']) ?? 'right',
        showMarkers: (config['showMarkers'] as boolean) ?? false,
        showDataBadge: (config['showDataBadge'] as boolean | undefined) ?? true,
        referenceLines: config['referenceLines'] as LineChartWidgetConfig['referenceLines'],
        filters: config['filters'] as WidgetFilterConfig[] | undefined,
        ...chartValueLabelsConfig('seriesLabels', config['seriesLabels']),
        ...(typeof config['valueAxisTitle'] === 'string' && config['valueAxisTitle'] !== '' && { valueAxisTitle: config['valueAxisTitle'] }),
        ...lineChartSeriesFromPersisted(config)
      };
    }
  });

  // Stats Grid Widget
  registry.registerWidget<StatsGridWidgetConfig, StatsGridConfigResult>({
    type: 'statsGrid',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.statsGridLabel,
    component: StatsGridWidgetComponent,
    configDialogComponent: StatsGridConfigDialogComponent,
    configDialogSize: { width: 800, height: 700, minWidth: 600, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.statsGridConfigTitle,
    defaultSize: { colSpan: 3, rowSpan: 1 },
    supportedDataSources: ['aggregation'],
    getInitialConfig: (widget) => {
      const statsWidget = widget as StatsGridWidgetConfig;
      const dataSource = statsWidget.dataSource as AggregationDataSource;
      return {
        initialStats: statsWidget.stats,
        initialQueries: dataSource?.queries ?? [],
        initialColumns: statsWidget.columns
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      stats: result.stats,
      columns: result.columns,
      dataSource: {
        type: 'aggregation',
        queries: result.queries
      }
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): StatsGridWidgetConfig => ({
      ...base,
      type: 'statsGrid',
      colSpan: 3,
      dataSource: {
        type: 'aggregation',
        queries: []
      },
      stats: [],
      columns: 3
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: StatsGridWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'aggregation',
      config: {
        stats: widget.stats,
        columns: widget.columns,
        queries: widget.dataSource.type === 'aggregation'
          ? (widget.dataSource as AggregationDataSource).queries
          : []
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): StatsGridWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'statsGrid',
        dataSource: {
          type: 'aggregation',
          queries: (config['queries'] as AggregationDataSource['queries']) ?? []
        },
        stats: (config['stats'] as StatsGridWidgetConfig['stats']) ?? [],
        columns: (config['columns'] as number) ?? 3
      };
    }
  });

  // Status Indicator Widget
  registry.registerWidget<StatusIndicatorWidgetConfig, StatusIndicatorConfigResult>({
    type: 'statusIndicator',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.statusIndicatorLabel,
    component: StatusIndicatorWidgetComponent,
    configDialogComponent: StatusIndicatorConfigDialogComponent,
    configDialogSize: { width: 600, height: 600, minWidth: 500, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.statusIndicatorConfigTitle,
    defaultSize: { colSpan: 1, rowSpan: 1 },
    supportedDataSources: ['serviceCall'],
    getInitialConfig: (widget) => {
      const statusWidget = widget as StatusIndicatorWidgetConfig;
      const dataSource = statusWidget.dataSource as ServiceCallDataSource;
      return {
        initialCallType: dataSource?.callType,
        initialModelName: dataSource?.modelName,
        initialServiceType: dataSource?.serviceType,
        initialTrueLabel: statusWidget.trueLabel,
        initialFalseLabel: statusWidget.falseLabel,
        initialTrueColor: statusWidget.trueColor,
        initialFalseColor: statusWidget.falseColor
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      dataSource: {
        type: 'serviceCall',
        callType: result.callType,
        modelName: result.modelName,
        serviceType: result.serviceType
      },
      trueLabel: result.trueLabel,
      falseLabel: result.falseLabel,
      trueColor: result.trueColor,
      falseColor: result.falseColor
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): StatusIndicatorWidgetConfig => ({
      ...base,
      type: 'statusIndicator',
      colSpan: 1,
      dataSource: {
        type: 'serviceCall',
        callType: 'modelAvailable'
      },
      trueLabel: 'ENABLED',
      falseLabel: 'DISABLED'
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: StatusIndicatorWidgetConfig): WidgetPersistenceData => {
      const dataSource = widget.dataSource as ServiceCallDataSource;
      return {
        dataSourceType: 'serviceCall',
        config: {
          callType: dataSource.callType,
          modelName: dataSource.modelName,
          serviceType: dataSource.serviceType,
          customEndpoint: dataSource.customEndpoint,
          trueLabel: widget.trueLabel,
          falseLabel: widget.falseLabel,
          trueColor: widget.trueColor,
          falseColor: widget.falseColor
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): StatusIndicatorWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'statusIndicator',
        dataSource: {
          type: 'serviceCall',
          callType: (config['callType'] as ServiceCallDataSource['callType']) ?? 'modelAvailable',
          modelName: config['modelName'] as string | undefined,
          serviceType: config['serviceType'] as ServiceCallDataSource['serviceType'],
          customEndpoint: config['customEndpoint'] as string | undefined
        },
        trueLabel: config['trueLabel'] as string | undefined,
        falseLabel: config['falseLabel'] as string | undefined,
        trueColor: config['trueColor'] as string | undefined,
        falseColor: config['falseColor'] as string | undefined
      };
    }
  });

  // Service Health Widget
  registry.registerWidget<ServiceHealthWidgetConfig, ServiceHealthConfigResult>({
    type: 'serviceHealth',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.serviceHealthLabel,
    component: ServiceHealthWidgetComponent,
    configDialogComponent: ServiceHealthConfigDialogComponent,
    configDialogSize: { width: 600, height: 550, minWidth: 500, minHeight: 400 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.serviceHealthConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 1 },
    supportedDataSources: ['serviceCall'],
    getInitialConfig: (widget) => {
      const healthWidget = widget as ServiceHealthWidgetConfig;
      const dataSource = healthWidget.dataSource as ServiceCallDataSource;
      return {
        initialServiceType: dataSource?.serviceType,
        initialCustomEndpoint: dataSource?.customEndpoint,
        initialShowPulse: healthWidget.showPulse,
        initialNavigateOnClick: healthWidget.navigateOnClick,
        initialDetailRoute: healthWidget.detailRoute
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      dataSource: {
        type: 'serviceCall',
        callType: 'healthCheck',
        serviceType: result.serviceType,
        customEndpoint: result.customEndpoint
      },
      showPulse: result.showPulse,
      navigateOnClick: result.navigateOnClick,
      detailRoute: result.detailRoute
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): ServiceHealthWidgetConfig => ({
      ...base,
      type: 'serviceHealth',
      colSpan: 2,
      dataSource: {
        type: 'serviceCall',
        callType: 'healthCheck',
        serviceType: 'identity'
      },
      showPulse: true,
      navigateOnClick: false
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: ServiceHealthWidgetConfig): WidgetPersistenceData => {
      const dataSource = widget.dataSource as ServiceCallDataSource;
      return {
        dataSourceType: 'serviceCall',
        config: {
          callType: dataSource.callType,
          serviceType: dataSource.serviceType,
          customEndpoint: dataSource.customEndpoint,
          navigateOnClick: widget.navigateOnClick,
          detailRoute: widget.detailRoute,
          showPulse: widget.showPulse
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): ServiceHealthWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'serviceHealth',
        dataSource: {
          type: 'serviceCall',
          callType: 'healthCheck',
          serviceType: (config['serviceType'] as ServiceCallDataSource['serviceType']) ?? 'identity',
          customEndpoint: config['customEndpoint'] as string | undefined
        },
        navigateOnClick: config['navigateOnClick'] as boolean | undefined,
        detailRoute: config['detailRoute'] as string | undefined,
        showPulse: (config['showPulse'] as boolean) ?? true
      };
    }
  });

  // Widget Group Widget
  registry.registerWidget<WidgetGroupConfig, WidgetGroupConfigResult>({
    type: 'widgetGroup',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.widgetGroupLabel,
    component: WidgetGroupComponent,
    configDialogComponent: WidgetGroupConfigDialogComponent,
    configDialogSize: { width: 800, height: 700, minWidth: 600, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.widgetGroupConfigTitle,
    defaultSize: { colSpan: 4, rowSpan: 2 },
    supportedDataSources: ['repeaterQuery'],
    getInitialConfig: (widget) => {
      const groupWidget = widget as WidgetGroupConfig;
      const dataSource = groupWidget.dataSource;
      const hasQuery = dataSource.type === 'repeaterQuery' && dataSource.queryRtId;
      const hasCkType = dataSource.type === 'repeaterQuery' && dataSource.ckTypeId;

      return {
        initialDataSourceMode: hasQuery ? 'persistentQuery' : (hasCkType ? 'ckType' : 'persistentQuery'),
        initialQueryRtId: hasQuery ? dataSource.queryRtId : undefined,
        initialQueryName: hasQuery ? dataSource.queryName : undefined,
        initialQueryFamily: hasQuery ? dataSource.queryFamily : undefined,
        initialCkTypeId: hasCkType ? dataSource.ckTypeId : undefined,
        initialFilters: hasCkType ? dataSource.filters : undefined,
        initialMaxItems: dataSource.type === 'repeaterQuery' ? dataSource.maxItems : undefined,
        initialChildTemplate: groupWidget.childTemplate,
        initialLayout: groupWidget.layout,
        initialGridColumns: groupWidget.gridColumns,
        initialMinChildWidth: groupWidget.minChildWidth,
        initialGap: groupWidget.gap,
        initialEmptyMessage: groupWidget.emptyMessage
      };
    },
    applyConfigResult: (widget, result) => {
      // Build the repeater data source
      const useCkType = result.dataSourceMode === 'ckType' && result.ckTypeId;
      const dataSource: RepeaterQueryDataSource = {
        type: 'repeaterQuery',
        queryRtId: result.dataSourceMode === 'persistentQuery' ? result.queryRtId : undefined,
        queryName: result.dataSourceMode === 'persistentQuery' ? result.queryName : undefined,
        queryFamily: result.dataSourceMode === 'persistentQuery' ? result.queryFamily : undefined,
        ckTypeId: useCkType ? result.ckTypeId : undefined,
        filters: useCkType && result.filters ? result.filters.map(f => ({
          attributePath: f.attributePath,
          operator: String(f.operator),
          comparisonValue: f.comparisonValue
        })) : undefined,
        maxItems: result.maxItems
      };

      return {
        ...widget,
        dataSource,
        childTemplate: result.childTemplate,
        layout: result.layout,
        gridColumns: result.gridColumns,
        minChildWidth: result.minChildWidth,
        gap: result.gap,
        emptyMessage: result.emptyMessage
      };
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): WidgetGroupConfig => ({
      ...base,
      type: 'widgetGroup',
      colSpan: 4,
      rowSpan: 2,
      dataSource: {
        type: 'repeaterQuery',
        maxItems: 20
      },
      childTemplate: {
        widgetType: 'kpi',
        titleTemplate: '$rtWellKnownName',
        attributeMappings: {
          valueAttribute: 'value'
        }
      },
      layout: 'grid',
      gridColumns: 4,
      gap: 8
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: WidgetGroupConfig): WidgetPersistenceData => {
      const dataSource = widget.dataSource as RepeaterQueryDataSource;
      const hasQuery = !!dataSource.queryRtId;

      return {
        dataSourceType: 'repeaterQuery',
        dataSourceRtId: hasQuery ? dataSource.queryRtId : undefined,
        dataSourceCkTypeId: !hasQuery ? dataSource.ckTypeId : undefined,
        config: {
          queryName: dataSource.queryName,
          ...(dataSource.queryFamily && { queryFamily: dataSource.queryFamily }),
          maxItems: dataSource.maxItems,
          filters: dataSource.filters,
          childTemplate: widget.childTemplate,
          layout: widget.layout,
          gridColumns: widget.gridColumns,
          minChildWidth: widget.minChildWidth,
          gap: widget.gap,
          emptyMessage: widget.emptyMessage
        }
      };
    },

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): WidgetGroupConfig => {
      const config = parseConfig(data);
      const hasQuery = !!data.dataSourceRtId;
      const persistedFamily = config['queryFamily'];

      const dataSource: RepeaterQueryDataSource = {
        type: 'repeaterQuery',
        queryRtId: hasQuery ? data.dataSourceRtId ?? undefined : undefined,
        queryName: hasQuery ? config['queryName'] as string | undefined : undefined,
        queryFamily: hasQuery && (persistedFamily === 'runtime' || persistedFamily === 'streamData')
          ? persistedFamily
          : undefined,
        ckTypeId: !hasQuery ? data.dataSourceCkTypeId ?? undefined : undefined,
        filters: !hasQuery ? config['filters'] as WidgetFilterConfig[] | undefined : undefined,
        maxItems: config['maxItems'] as number | undefined
      };

      const childTemplate = config['childTemplate'] as WidgetGroupConfig['childTemplate'] ?? {
        widgetType: 'kpi',
        titleTemplate: '$rtWellKnownName',
        attributeMappings: { valueAttribute: 'value' }
      };

      return {
        ...base,
        rtId: data.rtId,
        type: 'widgetGroup',
        dataSource,
        childTemplate,
        layout: (config['layout'] as WidgetGroupConfig['layout']) ?? 'grid',
        gridColumns: config['gridColumns'] as number | undefined,
        minChildWidth: config['minChildWidth'] as number | undefined,
        gap: config['gap'] as number | undefined,
        emptyMessage: config['emptyMessage'] as string | undefined
      };
    }
  });

  // Markdown Widget
  registry.registerWidget<MarkdownWidgetConfig, MarkdownConfigResult>({
    type: 'markdown',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.markdownLabel,
    component: MarkdownWidgetComponent,
    configDialogComponent: MarkdownConfigDialogComponent,
    configDialogSize: { width: 900, height: 700, minWidth: 650, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.markdownConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['static'],
    getInitialConfig: (widget) => {
      const mdWidget = widget as MarkdownWidgetConfig;
      return {
        initialContent: mdWidget.content,
        initialResolveVariables: mdWidget.resolveVariables,
        initialPadding: mdWidget.padding,
        initialTextAlign: mdWidget.textAlign
      };
    },
    applyConfigResult: (widget, result) => ({
      ...widget,
      content: result.content,
      resolveVariables: result.resolveVariables,
      padding: result.padding,
      textAlign: result.textAlign,
      dataSource: { type: 'static', data: result.content }
    }),

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): MarkdownWidgetConfig => ({
      ...base,
      type: 'markdown',
      colSpan: 2,
      rowSpan: 2,
      dataSource: { type: 'static', data: null },
      content: '',
      resolveVariables: true
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: MarkdownWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'static',
      config: {
        content: widget.content,
        resolveVariables: widget.resolveVariables,
        padding: widget.padding,
        textAlign: widget.textAlign
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): MarkdownWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'markdown',
        dataSource: { type: 'static', data: config['content'] ?? '' },
        content: (config['content'] as string) ?? '',
        resolveVariables: (config['resolveVariables'] as boolean) ?? true,
        padding: config['padding'] as string | undefined,
        textAlign: config['textAlign'] as MarkdownWidgetConfig['textAlign']
      };
    }
  });

  // Heatmap Widget
  registry.registerWidget<HeatmapWidgetConfig, HeatmapConfigResult>({
    type: 'heatmap',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.heatmapLabel,
    component: HeatmapWidgetComponent,
    configDialogComponent: HeatmapConfigDialogComponent,
    configDialogSize: { width: 750, height: 650, minWidth: 550, minHeight: 450 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.heatmapConfigTitle,
    defaultSize: { colSpan: 3, rowSpan: 2 },
    supportedDataSources: ['persistentQuery'],
    getInitialConfig: (widget) => {
      const heatmapWidget = widget as HeatmapWidgetConfig;
      const dataSource = heatmapWidget.dataSource;
      const isPersistentQuery = dataSource.type === 'persistentQuery';

      return {
        initialQueryRtId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryRtId : undefined,
        initialQueryName: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryName : undefined,
        initialQueryFamily: isPersistentQuery ? (dataSource as PersistentQueryDataSource).queryFamily : undefined,
        initialIgnoreTimeFilter: isPersistentQuery ? (dataSource as PersistentQueryDataSource).ignoreTimeFilter : undefined,
        initialEntitySelectorId: isPersistentQuery ? (dataSource as PersistentQueryDataSource).entitySelectorId : undefined,
        initialDateField: heatmapWidget.dateField,
        initialDateEndField: heatmapWidget.dateEndField,
        initialValueField: heatmapWidget.valueField,
        initialAggregation: heatmapWidget.aggregation,
        initialWeightField: heatmapWidget.weightField,
        initialTimestampIsBucketEnd: heatmapWidget.timestampIsBucketEnd,
        initialBucketWidthMinutes: heatmapWidget.bucketWidthMinutes,
        initialTimeWindow: heatmapWidget.timeWindow,
        initialColorScheme: heatmapWidget.colorScheme,
        initialColorMode: heatmapWidget.colorMode,
        initialThresholdTarget: heatmapWidget.thresholdTarget,
        initialShowLegend: heatmapWidget.showLegend,
        initialLegendPosition: heatmapWidget.legendPosition,
        initialDecimalPlaces: heatmapWidget.decimalPlaces,
        initialCompactNumbers: heatmapWidget.compactNumbers,
        initialValueMultiplier: heatmapWidget.valueMultiplier,
        initialFilters: heatmapWidget.filters
      };
    },
    applyConfigResult: (widget, result) => {
      const dataSource: PersistentQueryDataSource = {
        type: 'persistentQuery',
        queryRtId: result.queryRtId,
        queryName: result.queryName,
        queryFamily: result.queryFamily,
        ignoreTimeFilter: result.ignoreTimeFilter,
        entitySelectorId: result.entitySelectorId
      };

      const filters: WidgetFilterConfig[] | undefined = result.filters?.map(f => ({
        attributePath: f.attributePath,
        operator: String(f.operator),
        comparisonValue: f.comparisonValue
      }));

      return {
        ...widget,
        dataSource,
        dateField: result.dateField,
        dateEndField: result.dateEndField,
        valueField: result.valueField,
        aggregation: result.aggregation,
        weightField: result.weightField,
        timestampIsBucketEnd: result.timestampIsBucketEnd,
        bucketWidthMinutes: result.bucketWidthMinutes,
        timeWindow: result.timeWindow,
        colorScheme: result.colorScheme,
        colorMode: result.colorMode,
        thresholdTarget: result.thresholdTarget,
        showLegend: result.showLegend,
        legendPosition: result.legendPosition,
        decimalPlaces: result.decimalPlaces,
        compactNumbers: result.compactNumbers,
        valueMultiplier: result.valueMultiplier,
        filters
      } as HeatmapWidgetConfig;
    },

    // SOLID: Factory function
    createDefaultConfig: (base: BaseWidgetConfig): HeatmapWidgetConfig => ({
      ...base,
      type: 'heatmap',
      colSpan: 3,
      rowSpan: 2,
      dataSource: createDefaultPersistentQueryDataSource(),
      dateField: '',
      aggregation: 'count',
      colorScheme: 'green',
      showLegend: true,
      legendPosition: 'bottom'
    }),

    // SOLID: Serialization for persistence
    toPersistedConfig: (widget: HeatmapWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'persistentQuery',
      dataSourceRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
      config: {
        dateField: widget.dateField,
        dateEndField: widget.dateEndField,
        valueField: widget.valueField,
        aggregation: widget.aggregation,
        // AB#7956 options: omitted when unset, so existing heatmaps encode byte-identically.
        ...(widget.weightField && { weightField: widget.weightField }),
        ...(widget.timestampIsBucketEnd && { timestampIsBucketEnd: true }),
        ...(widget.bucketWidthMinutes != null && { bucketWidthMinutes: widget.bucketWidthMinutes }),
        ...(isValidHeatmapTimeWindow(widget.timeWindow) && {
          timeWindow: { value: widget.timeWindow.value, unit: widget.timeWindow.unit }
        }),
        colorScheme: widget.colorScheme,
        ...(widget.colorMode && { colorMode: widget.colorMode }),
        ...(widget.thresholdTarget != null && { thresholdTarget: widget.thresholdTarget }),
        showLegend: widget.showLegend,
        legendPosition: widget.legendPosition,
        decimalPlaces: widget.decimalPlaces,
        compactNumbers: widget.compactNumbers,
        valueMultiplier: widget.valueMultiplier,
        queryName: (widget.dataSource as PersistentQueryDataSource).queryName,
        queryRtId: (widget.dataSource as PersistentQueryDataSource).queryRtId,
        ...((widget.dataSource as PersistentQueryDataSource).queryFamily && {
          queryFamily: (widget.dataSource as PersistentQueryDataSource).queryFamily
        }),
        ...((widget.dataSource as PersistentQueryDataSource).ignoreTimeFilter && {
          ignoreTimeFilter: true
        }),
        ...timeShiftConfig(widget.dataSource as PersistentQueryDataSource),
        ...((widget.dataSource as PersistentQueryDataSource).entitySelectorId && {
          entitySelectorId: (widget.dataSource as PersistentQueryDataSource).entitySelectorId
        }),
        filters: widget.filters
      }
    }),

    // SOLID: Deserialization from persistence
    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): HeatmapWidgetConfig => {
      const config = parseConfig(data);
      const dataSource = buildDataSourceFromPersisted(data, config) as PersistentQueryDataSource;

      return {
        ...base,
        rtId: data.rtId,
        type: 'heatmap',
        dataSource,
        dateField: (config['dateField'] as string) ?? '',
        dateEndField: config['dateEndField'] as string | undefined,
        valueField: config['valueField'] as string | undefined,
        aggregation: (config['aggregation'] as HeatmapWidgetConfig['aggregation']) ?? 'count',
        weightField: config['weightField'] as string | undefined,
        timestampIsBucketEnd: config['timestampIsBucketEnd'] === true ? true : undefined,
        bucketWidthMinutes: typeof config['bucketWidthMinutes'] === 'number' ? config['bucketWidthMinutes'] : undefined,
        timeWindow: isValidHeatmapTimeWindow(config['timeWindow'] as HeatmapTimeWindow | undefined)
          ? config['timeWindow'] as HeatmapTimeWindow
          : undefined,
        colorScheme: (config['colorScheme'] as HeatmapWidgetConfig['colorScheme']) ?? 'green',
        colorMode: config['colorMode'] as HeatmapWidgetConfig['colorMode'] | undefined,
        thresholdTarget: config['thresholdTarget'] as number | undefined,
        showLegend: (config['showLegend'] as boolean) ?? true,
        legendPosition: (config['legendPosition'] as HeatmapWidgetConfig['legendPosition']) ?? 'bottom',
        decimalPlaces: config['decimalPlaces'] as number | undefined,
        compactNumbers: config['compactNumbers'] as boolean | undefined,
        valueMultiplier: config['valueMultiplier'] as number | undefined,
        filters: config['filters'] as WidgetFilterConfig[] | undefined
      };
    }
  });

  // Status List Widget
  registry.registerWidget<StatusListWidgetConfig, StatusListConfigResult>({
    type: 'statusList',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.statusListLabel,
    component: StatusListWidgetComponent,
    configDialogComponent: StatusListConfigDialogComponent,
    configDialogSize: { width: 650, height: 550, minWidth: 500, minHeight: 400 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.statusListConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['runtimeEntity'],

    getInitialConfig: (widget) => {
      const slWidget = widget as StatusListWidgetConfig;
      return {
        initialCkTypeId: slWidget.ckTypeId,
        initialLabelField: slWidget.labelField,
        initialStatusField: slWidget.statusField,
        initialStatusColors: slWidget.statusColors
      };
    },

    applyConfigResult: (widget, result) => ({
      ...widget,
      ckTypeId: result.ckTypeId,
      labelField: result.labelField,
      statusField: result.statusField,
      statusColors: result.statusColors,
      dataSource: { type: 'runtimeEntity' as const, ckTypeId: result.ckTypeId }
    } as StatusListWidgetConfig),

    createDefaultConfig: (base: BaseWidgetConfig): StatusListWidgetConfig => ({
      ...base,
      type: 'statusList',
      colSpan: 3,
      rowSpan: 1,
      dataSource: { type: 'runtimeEntity' },
      ckTypeId: '',
      labelField: 'name',
      statusField: ''
    }),

    toPersistedConfig: (widget: StatusListWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      dataSourceCkTypeId: widget.ckTypeId,
      config: {
        ckTypeId: widget.ckTypeId,
        labelField: widget.labelField,
        statusField: widget.statusField,
        statusColors: widget.statusColors
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): StatusListWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'statusList',
        dataSource: { type: 'runtimeEntity' as const, ckTypeId: data.ckTypeId ?? config['ckTypeId'] as string },
        ckTypeId: (config['ckTypeId'] as string) ?? data.ckTypeId ?? '',
        labelField: (config['labelField'] as string) ?? 'name',
        statusField: (config['statusField'] as string) ?? '',
        statusColors: config['statusColors'] as StatusListWidgetConfig['statusColors']
      };
    }
  });

  // Summary Card Widget
  registry.registerWidget<SummaryCardWidgetConfig, SummaryCardConfigResult>({
    type: 'summaryCard',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.summaryCardLabel,
    component: SummaryCardWidgetComponent,
    configDialogComponent: SummaryCardConfigDialogComponent,
    configDialogSize: { width: 750, height: 650, minWidth: 600, minHeight: 500 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.summaryCardConfigTitle,
    defaultSize: { colSpan: 2, rowSpan: 2 },
    supportedDataSources: ['runtimeEntity'],

    getInitialConfig: (widget) => {
      const scWidget = widget as SummaryCardWidgetConfig;
      return {
        initialColumns: scWidget.columns,
        initialTiles: scWidget.tiles
      };
    },

    applyConfigResult: (widget, result) => ({
      ...widget,
      columns: result.columns,
      tiles: result.tiles,
      dataSource: { type: 'runtimeEntity' as const }
    } as SummaryCardWidgetConfig),

    createDefaultConfig: (base: BaseWidgetConfig): SummaryCardWidgetConfig => ({
      ...base,
      type: 'summaryCard',
      colSpan: 2,
      rowSpan: 2,
      dataSource: { type: 'runtimeEntity' },
      columns: 2,
      tiles: []
    }),

    toPersistedConfig: (widget: SummaryCardWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      config: {
        columns: widget.columns,
        tiles: widget.tiles
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): SummaryCardWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'summaryCard',
        dataSource: { type: 'runtimeEntity' as const, ckTypeId: data.ckTypeId ?? 'configured' } as RuntimeEntityDataSource,
        columns: (config['columns'] as number) ?? 2,
        tiles: (config['tiles'] as SummaryCardWidgetConfig['tiles']) ?? []
      };
    }
  });

  // Alert Banner Widget
  registry.registerWidget<AlertBannerWidgetConfig, AlertBannerConfigResult>({
    type: 'alertBanner',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.alertBannerLabel,
    component: AlertBannerWidgetComponent,
    configDialogComponent: AlertBannerConfigDialogComponent,
    configDialogSize: { width: 500, height: 400, minWidth: 400, minHeight: 300 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.alertBannerConfigTitle,
    defaultSize: { colSpan: 4, rowSpan: 1 },
    supportedDataSources: ['runtimeEntity'],

    getInitialConfig: (widget) => {
      const abWidget = widget as AlertBannerWidgetConfig;
      return {
        ckTypeId: abWidget.ckTypeId ?? 'System.Notification/StatefulEvent',
        rotationInterval: abWidget.rotationInterval ?? 5000,
        showIcon: abWidget.showIcon ?? true,
        maxAlerts: abWidget.maxAlerts ?? 20
      };
    },

    applyConfigResult: (widget, result) => ({
      ...widget,
      ckTypeId: result.ckTypeId,
      rotationInterval: result.rotationInterval,
      showIcon: result.showIcon,
      maxAlerts: result.maxAlerts
    } as AlertBannerWidgetConfig),

    createDefaultConfig: (base: BaseWidgetConfig): AlertBannerWidgetConfig => ({
      ...base,
      type: 'alertBanner',
      colSpan: 4,
      rowSpan: 1,
      dataSource: { type: 'runtimeEntity' },
      ckTypeId: 'System.Notification/StatefulEvent'
    }),

    toPersistedConfig: (widget: AlertBannerWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      dataSourceCkTypeId: widget.ckTypeId ?? 'System.Notification/StatefulEvent',
      config: {
        ckTypeId: widget.ckTypeId,
        rotationInterval: widget.rotationInterval,
        showIcon: widget.showIcon,
        maxAlerts: widget.maxAlerts
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): AlertBannerWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'alertBanner',
        dataSource: { type: 'runtimeEntity' as const, ckTypeId: data.ckTypeId ?? 'System.Notification/StatefulEvent' },
        ckTypeId: (config['ckTypeId'] as string) ?? data.ckTypeId ?? 'System.Notification/StatefulEvent',
        rotationInterval: config['rotationInterval'] as number | undefined,
        showIcon: config['showIcon'] as boolean | undefined,
        maxAlerts: config['maxAlerts'] as number | undefined
      };
    }
  });

  // Alert List Widget
  registry.registerWidget<AlertListWidgetConfig, AlertListConfigResult>({
    type: 'alertList',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.alertListLabel,
    component: AlertListWidgetComponent,
    configDialogComponent: AlertListConfigDialogComponent,
    configDialogSize: { width: 500, height: 400, minWidth: 400, minHeight: 300 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.alertListConfigTitle,
    defaultSize: { colSpan: 3, rowSpan: 3 },
    supportedDataSources: ['runtimeEntity'],

    getInitialConfig: (widget) => {
      const alWidget = widget as AlertListWidgetConfig;
      return {
        ckTypeId: alWidget.ckTypeId ?? 'System.Notification/StatefulEvent',
        showTimestamp: alWidget.showTimestamp ?? true,
        sortBySeverity: alWidget.sortBySeverity ?? true,
        maxAlerts: alWidget.maxAlerts ?? 50
      };
    },

    applyConfigResult: (widget, result) => ({
      ...widget,
      ckTypeId: result.ckTypeId,
      showTimestamp: result.showTimestamp,
      sortBySeverity: result.sortBySeverity,
      maxAlerts: result.maxAlerts
    } as AlertListWidgetConfig),

    createDefaultConfig: (base: BaseWidgetConfig): AlertListWidgetConfig => ({
      ...base,
      type: 'alertList',
      colSpan: 3,
      rowSpan: 3,
      dataSource: { type: 'runtimeEntity' },
      ckTypeId: 'System.Notification/StatefulEvent'
    }),

    toPersistedConfig: (widget: AlertListWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'runtimeEntity',
      dataSourceCkTypeId: widget.ckTypeId ?? 'System.Notification/StatefulEvent',
      config: {
        ckTypeId: widget.ckTypeId,
        showTimestamp: widget.showTimestamp,
        sortBySeverity: widget.sortBySeverity,
        maxAlerts: widget.maxAlerts
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): AlertListWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'alertList',
        dataSource: { type: 'runtimeEntity' as const, ckTypeId: data.ckTypeId ?? 'System.Notification/StatefulEvent' },
        ckTypeId: (config['ckTypeId'] as string) ?? data.ckTypeId ?? 'System.Notification/StatefulEvent',
        showTimestamp: config['showTimestamp'] as boolean | undefined,
        sortBySeverity: config['sortBySeverity'] as boolean | undefined,
        maxAlerts: config['maxAlerts'] as number | undefined
      };
    }
  });

  // AI Insights Widget
  registry.registerWidget<AiInsightsWidgetConfig, AiInsightsConfigResult>({
    type: 'aiInsights',
    label: DEFAULT_WIDGET_TYPES_MESSAGES.aiInsightsLabel,
    component: AiInsightsWidgetComponent,
    configDialogComponent: AiInsightsConfigDialogComponent,
    configDialogSize: { width: 600, height: 660, minWidth: 450, minHeight: 400 },
    configDialogTitle: DEFAULT_WIDGET_TYPES_MESSAGES.aiInsightsConfigTitle,
    defaultSize: { colSpan: 3, rowSpan: 2 },
    supportedDataSources: ['static'],

    getInitialConfig: (widget) => {
      const aiWidget = widget as AiInsightsWidgetConfig;
      return {
        apiKey: aiWidget.apiKey,
        model: aiWidget.model ?? 'claude-sonnet-4-20250514',
        domainContext: aiWidget.domainContext ?? 'energy management',
        // Only a prompt the user entered; empty = the default prompt in the UI language at request time.
        systemPrompt: aiWidget.systemPrompt ?? '',
        refreshInterval: aiWidget.refreshInterval ?? 0,
        maxInsights: aiWidget.maxInsights ?? 4
      };
    },

    applyConfigResult: (widget, result) => ({
      ...widget,
      apiKey: result.apiKey,
      model: result.model,
      systemPrompt: result.systemPrompt,
      domainContext: result.domainContext,
      refreshInterval: result.refreshInterval,
      maxInsights: result.maxInsights,
      dataSource: { type: 'static' as const }
    } as AiInsightsWidgetConfig),

    createDefaultConfig: (base: BaseWidgetConfig): AiInsightsWidgetConfig => ({
      ...base,
      type: 'aiInsights',
      colSpan: 3,
      rowSpan: 2,
      dataSource: { type: 'static' },
      refreshInterval: 0,
      maxInsights: 4,
      domainContext: 'energy management'
    }),

    toPersistedConfig: (widget: AiInsightsWidgetConfig): WidgetPersistenceData => ({
      dataSourceType: 'static',
      config: {
        apiKey: widget.apiKey,
        model: widget.model,
        systemPrompt: widget.systemPrompt,
        refreshInterval: widget.refreshInterval,
        maxInsights: widget.maxInsights,
        domainContext: widget.domainContext
      }
    }),

    fromPersistedConfig: (data: PersistedWidgetData, base: BaseWidgetConfig): AiInsightsWidgetConfig => {
      const config = parseConfig(data);
      return {
        ...base,
        rtId: data.rtId,
        type: 'aiInsights',
        dataSource: { type: 'static' as const },
        apiKey: config['apiKey'] as string | undefined,
        model: config['model'] as string | undefined,
        systemPrompt: config['systemPrompt'] as string | undefined,
        refreshInterval: (config['refreshInterval'] as number) ?? 0,
        maxInsights: (config['maxInsights'] as number) ?? 4,
        domainContext: (config['domainContext'] as string) ?? 'energy management'
      };
    }
  });

  // Note: Process Widget registration moved to process-widget-registration.ts
  // Use provideProcessWidget() or registerProcessWidget() to enable it
}

/**
 * Provides the widget registry with all built-in widgets registered.
 * Add this to your app's providers array.
 *
 * Usage:
 * ```typescript
 * bootstrapApplication(AppComponent, {
 *   providers: [
 *     provideDefaultWidgets()
 *   ]
 * });
 * ```
 */
export function provideDefaultWidgets(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppInitializer(() => {
      const registry = inject(WidgetRegistryService);
      registerDefaultWidgets(registry);
    })
  ]);
}

/**
 * Optional presentation settings of a pie chart for the board JSON (AB#5622): written only when
 * set, so boards without them persist exactly as before.
 */
function pieChartPresentationConfig(widget: PieChartWidgetConfig): Record<string, unknown> {
  return {
    ...(widget.categoryColors && Object.keys(widget.categoryColors).length ? { categoryColors: widget.categoryColors } : {}),
    ...chartValueLabelsConfig('categoryLabels', widget.categoryLabels),
    ...(widget.labelPosition ? { labelPosition: widget.labelPosition } : {}),
    ...(widget.hideLabelsBelowPercent ? { hideLabelsBelowPercent: widget.hideLabelsBelowPercent } : {})
  };
}

/** The string-valued entries of a JSON object (non-string colour values are dropped). */
function stringEntries(record: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(record).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

/** `{ [key]: labels }` when the map has a usable entry, else nothing, so charts without names encode exactly as before. */
function chartValueLabelsConfig(key: 'categoryLabels' | 'seriesLabels', labels: unknown): Partial<Record<'categoryLabels' | 'seriesLabels', LocalizedChartValueLabels>> {
  const normalized = normalizeChartValueLabels(labels);
  return normalized ? { [key]: normalized } : {};
}

/** Reads {@link pieChartPresentationConfig} back; unknown or missing values are left out. */
function readPieChartPresentationConfig(config: Record<string, unknown>): Partial<PieChartWidgetConfig> {
  const colors = config['categoryColors'];
  const position = config['labelPosition'];
  const minPercent = config['hideLabelsBelowPercent'];
  return {
    ...(colors && typeof colors === 'object' && !Array.isArray(colors) ? { categoryColors: stringEntries(colors as Record<string, unknown>) } : {}),
    ...chartValueLabelsConfig('categoryLabels', config['categoryLabels']),
    ...(position === 'inside' || position === 'outside' || position === 'none' ? { labelPosition: position } : {}),
    ...(typeof minPercent === 'number' && minPercent > 0 ? { hideLabelsBelowPercent: minPercent } : {})
  };
}

// ========== Main Provider Functions ==========

import { InjectionToken } from '@angular/core';
import { WidgetRegistration } from '../services/widget-registry.service';
import { MESHBOARD_MESSAGES, MeshBoardMessagesSource } from '../utils/meshboard-messages';
import { MESHBOARD_LANGUAGE, MeshBoardLanguageSource } from '../utils/meshboard-language';
import { normalizeKpiDecimalPlaces } from '../utils/kpi-decimal-places';
import { normalizeChartValueLabels, withPerLanguageValueLabels } from '../utils/chart-value-labels';

/**
 * Configuration options for MeshBoard
 */
export interface MeshBoardOptions {
  /** Whether to include default widgets (default: true) */
  includeDefaultWidgets?: boolean;
  /** Default grid columns (default: 6) */
  defaultColumns?: number;
  /** Default row height in pixels (default: 200) */
  defaultRowHeight?: number;
  /** Default gap between widgets in pixels (default: 16) */
  defaultGap?: number;
  /**
   * Host translations of the widget texts (AB#5622), provided as `MESHBOARD_MESSAGES` — e.g. the
   * table widget's list texts. Fixed object or signal. Absent = English.
   */
  messages?: MeshBoardMessagesSource;
  /**
   * The host's current UI language (AB#7655), provided as `MESHBOARD_LANGUAGE`: a culture code
   * (`de-AT`) or a signal of it for apps that switch the language at runtime. Board configurations
   * use it to pick per-language texts (table column `titles`, `valueLabels`). Absent = the default
   * texts (column `title`); MeshBoard never falls back to `LOCALE_ID`.
   */
  language?: MeshBoardLanguageSource;
}

/**
 * Injection token for MeshBoard options
 */
export const MESHBOARD_OPTIONS = new InjectionToken<MeshBoardOptions>('MESHBOARD_OPTIONS');

// Re-export from octo-services for convenience
export { TENANT_ID_PROVIDER } from '@meshmakers/octo-services';
export type { TenantIdProvider } from '@meshmakers/octo-services';

// Import for alias
import { TENANT_ID_PROVIDER } from '@meshmakers/octo-services';

/**
 * @deprecated Use TENANT_ID_PROVIDER from @meshmakers/octo-services instead
 */
export const MESHBOARD_TENANT_ID_PROVIDER = TENANT_ID_PROVIDER;

/**
 * Main provider function for the MeshBoard library.
 * This is the recommended way to configure MeshBoard in your application.
 *
 * Usage:
 * ```typescript
 * // app.config.ts
 * import { provideMeshBoard } from '@meshmakers/octo-meshboard';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideMeshBoard(),
 *     // or with options:
 *     provideMeshBoard({ defaultColumns: 4 })
 *   ]
 * };
 * ```
 */
export function provideMeshBoard(options?: MeshBoardOptions): EnvironmentProviders {
  const opts = { includeDefaultWidgets: true, ...options };

  const providers: (Provider | EnvironmentProviders)[] = [
    { provide: MESHBOARD_OPTIONS, useValue: opts }
  ];
  if (opts.messages) {
    providers.push({ provide: MESHBOARD_MESSAGES, useValue: opts.messages });
  }
  if (opts.language) {
    providers.push({ provide: MESHBOARD_LANGUAGE, useValue: opts.language });
  }

  // Include default widgets unless explicitly disabled
  if (opts.includeDefaultWidgets !== false) {
    providers.push(
      provideAppInitializer(() => {
        const registry = inject(WidgetRegistryService);
        registerDefaultWidgets(registry);
      })
    );
  }

  return makeEnvironmentProviders(providers);
}

/**
 * Provides the host translations of the MeshBoard widget texts (`MESHBOARD_MESSAGES`, AB#5622)
 * without `provideMeshBoard()` — for apps that register the widgets lazily.
 */
export function provideMeshBoardMessages(messages: MeshBoardMessagesSource): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: MESHBOARD_MESSAGES, useValue: messages }]);
}

/**
 * Provides the host's UI language (`MESHBOARD_LANGUAGE`, AB#7655) without `provideMeshBoard()` —
 * for apps that register the widgets lazily. A string or a signal (the widgets follow it).
 */
export function provideMeshBoardLanguage(language: MeshBoardLanguageSource): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: MESHBOARD_LANGUAGE, useValue: language }]);
}

/**
 * Provider function for registering custom widgets.
 * Use this to add your own widget types to MeshBoard.
 *
 * Usage:
 * ```typescript
 * // app.config.ts
 * import { provideMeshBoard, provideWidgetRegistrations } from '@meshmakers/octo-meshboard';
 * import { MyCustomWidget, MyCustomConfigDialog } from './widgets/my-custom-widget';
 *
 * const customWidgets: WidgetRegistration<AnyWidgetConfig, WidgetConfigResult>[] = [
 *   {
 *     type: 'myCustom',
 *     label: 'My Custom Widget', // i18n-raw-ok: example of a host's own widget name
 *     component: MyCustomWidget,
 *     configDialogComponent: MyCustomConfigDialog,
 *     defaultSize: { colSpan: 2, rowSpan: 1 },
 *     supportedDataSources: ['runtimeEntity'],
 *     // ... other registration options
 *   }
 * ];
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideMeshBoard(),
 *     provideWidgetRegistrations(customWidgets)
 *   ]
 * };
 * ```
 */
export function provideWidgetRegistrations(
  registrations: WidgetRegistration<AnyWidgetConfig, WidgetConfigResult>[]
): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppInitializer(() => {
      const registry = inject(WidgetRegistryService);
      for (const registration of registrations) {
        registry.registerWidget(registration);
      }
    })
  ]);
}

/**
 * Re-export WidgetRegistration type for convenience
 */
export type { WidgetRegistration } from '../services/widget-registry.service';

/**
 * Reads `additionalSeries` / `stacked` / `primarySeries` of a persisted line chart (AB#7951,
 * AB#7952). All keys are absent on a single-query chart, so the result is `{}` and the loaded config
 * has no such keys. Kept entries: query series with a key and a data source, formula series with a
 * key and a formula string (AB#7952). Entries of an unknown `kind` are dropped (a newer library may
 * store kinds this version does not know). The display options `visible` / `stacked` are kept only
 * as `false`.
 */
function lineChartSeriesFromPersisted(config: Record<string, unknown>): Pick<LineChartWidgetConfig, 'additionalSeries' | 'stacked' | 'primarySeries' | 'bucketMinutes' | 'excludedSeriesGroupValues'> {
  const out: Pick<LineChartWidgetConfig, 'additionalSeries' | 'stacked' | 'primarySeries' | 'bucketMinutes' | 'excludedSeriesGroupValues'> = {};
  const raw = config['additionalSeries'];
  if (Array.isArray(raw)) {
    const series = raw.filter((s): s is LineChartSeriesDefinition => {
      if (!s || typeof s !== 'object') return false;
      const entry = s as { kind?: unknown; key?: unknown; dataSource?: { queryRtId?: unknown }; formula?: unknown };
      if (typeof entry.key !== 'string') return false;
      if (entry.kind === 'query') return !!entry.dataSource && typeof entry.dataSource.queryRtId === 'string';
      if (entry.kind === 'formula') return typeof entry.formula === 'string';
      return false;
    });
    if (series.length > 0) out.additionalSeries = series;
  }
  if (config['stacked'] === true) out.stacked = true;
  const primary = config['primarySeries'];
  if (primary && typeof primary === 'object') {
    const options = displayOptionsOrUndefined(primary as LineChartSeriesDisplayOptions);
    if (options) out.primarySeries = options;
  }
  const bucketMinutes = bucketMinutesOrUndefined(config['bucketMinutes']);
  if (bucketMinutes) out.bucketMinutes = bucketMinutes;
  const excluded = excludedSeriesGroupValuesOrUndefined(config['excludedSeriesGroupValues']);
  if (excluded) out.excludedSeriesGroupValues = excluded;
  return out;
}

/** A supported fixed bucket size of a line chart (AB#8046), else `undefined` (pixel-driven buckets). */
function bucketMinutesOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && LINE_CHART_BUCKET_MINUTES.includes(value) ? value : undefined;
}

/** The excluded series group values of a line chart (AB#8128): the non-empty strings, without duplicates, else `undefined`. */
function excludedSeriesGroupValuesOrUndefined(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const values = [...new Set(value.filter((v): v is string => typeof v === 'string' && v !== ''))];
  return values.length > 0 ? values : undefined;
}

/**
 * Reads `additionalSeries` / `primarySeries` of a persisted bar chart (AB#7953) with the line chart
 * rules (unknown kinds dropped, display options only as `false`). The bar chart keeps only
 * `visible` of the primary options. Both keys are absent on a single-query bar chart.
 */
function barChartSeriesFromPersisted(config: Record<string, unknown>): Pick<BarChartWidgetConfig, 'additionalSeries' | 'primarySeries'> {
  const line = lineChartSeriesFromPersisted({ additionalSeries: config['additionalSeries'], primarySeries: config['primarySeries'] });
  const out: Pick<BarChartWidgetConfig, 'additionalSeries' | 'primarySeries'> = {};
  if (line.additionalSeries) out.additionalSeries = line.additionalSeries;
  const primary = barPrimaryOrUndefined(line.primarySeries);
  if (primary) out.primarySeries = primary;
  return out;
}

/** Bar chart primary options: `visible: false` and `missingValues` (AB#8046) when set, else `undefined`. */
function barPrimaryOrUndefined(options: LineChartSeriesDisplayOptions | undefined): BarChartWidgetConfig['primarySeries'] {
  const missingValues = missingValuesOrUndefined(options?.missingValues);
  const out: BarChartWidgetConfig['primarySeries'] = {
    ...(options?.visible === false && { visible: false }),
    ...(missingValues && { missingValues })
  };
  return Object.keys(out).length > 0 ? out : undefined;
}

/** `zero` / `carryForward`, else `undefined` (gap, the default, and unknown values). */
function missingValuesOrUndefined(value: unknown): SeriesMissingValues | undefined {
  return value === 'zero' || value === 'carryForward' ? value : undefined;
}

/**
 * Display options of the primary series reduced to their non-default values; `undefined` when all are
 * default: `visible` / `stacked` only as `false`, `missingValues` (+ its look-back) and `dashType`
 * (AB#8046) only when not the default. No colour: the primary query yields one series per group value.
 */
function displayOptionsOrUndefined(options: LineChartSeriesDisplayOptions | undefined): LineChartSeriesDisplayOptions | undefined {
  if (!options) return undefined;
  const missingValues = missingValuesOrUndefined(options.missingValues);
  const lookback = options.carryForwardLookbackMinutes;
  const out: LineChartSeriesDisplayOptions = {
    ...(options.visible === false && { visible: false }),
    ...(options.stacked === false && { stacked: false }),
    ...(missingValues && { missingValues }),
    ...(missingValues === 'carryForward' && typeof lookback === 'number' && lookback >= 0 && { carryForwardLookbackMinutes: lookback }),
    ...((options.dashType === 'dash' || options.dashType === 'dot') && { dashType: options.dashType })
  };
  return Object.keys(out).length > 0 ? out : undefined;
}
