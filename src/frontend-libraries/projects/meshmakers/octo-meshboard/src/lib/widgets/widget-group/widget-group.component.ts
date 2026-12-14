import {
  Component,
  Input,
  OnInit,
  OnChanges,
  SimpleChanges,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
  Signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  WidgetGroupConfig,
  KpiWidgetConfig,
  GaugeWidgetConfig,
  EntityCardWidgetConfig,
  AnyWidgetConfig,
  StaticDataSource,
  RuntimeEntityData
} from '../../models/meshboard.models';
import { MeshBoardDataService, RepeaterDataItem } from '../../services/meshboard-data.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the widget group: keys `MM.OCTO_MESHBOARD.WIDGET_GROUP.<member>`. */
export const WIDGET_GROUP_I18N_AREA = 'WIDGET_GROUP';
/** English defaults of the widget group texts (mirrored in i18n/en.json). */
export const DEFAULT_WIDGET_GROUP_MESSAGES = {
  noDataSource: 'No data source configured',
  invalidDataSource: 'Invalid data source type for Widget Group',
  noQueryOrType: 'No query or CK type configured',
  loadFailed: 'Failed to load data',
  itemTitle: 'Item {number}',
};
import { KpiWidgetComponent } from '../kpi-widget/kpi-widget.component';
import { GaugeWidgetComponent } from '../gauge-widget/gauge-widget.component';
import { EntityCardWidgetComponent } from '../entity-card-widget/entity-card-widget.component';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { normalizeKpiDecimalPlaces } from '../../utils/kpi-decimal-places';
import { injectMeshBoardMessages } from '../../utils/meshboard-messages';
import { injectWidgetTextResolver, WidgetTextResolver } from '../../utils/meshboard-language';

/**
 * Widget Group Component
 *
 * Renders a collection of child widgets based on data from a repeater query.
 * Acts as a container that executes a query and dynamically creates child widgets
 * for each row/entity returned.
 *
 * Example use case: Query returns 5 machines → 5 KPI widgets show each machine's status.
 */
@Component({
  selector: 'mm-widget-group',
  standalone: true,
  imports: [
    CommonModule,
    KpiWidgetComponent,
    GaugeWidgetComponent,
    EntityCardWidgetComponent,
    WidgetNotConfiguredComponent,
    WidgetLoadingComponent
  ],
  templateUrl: './widget-group.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './widget-group.component.scss'
})
export class WidgetGroupComponent implements DashboardWidget<WidgetGroupConfig, RepeaterDataItem[]>, OnInit, OnChanges {
  private readonly dataService = inject(MeshBoardDataService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly widgetText: WidgetTextResolver;
  protected readonly messages: ReturnType<typeof injectMeshBoardMessages>;
  protected readonly texts: Signal<typeof DEFAULT_WIDGET_GROUP_MESSAGES>;

  @Input() config!: WidgetGroupConfig;

  constructor() {
    this.texts = injectMeshBoardTexts(WIDGET_GROUP_I18N_AREA, DEFAULT_WIDGET_GROUP_MESSAGES);
    this.widgetText = injectWidgetTextResolver();
    this.messages = injectMeshBoardMessages();
  }

  // Signal mirror of the config input so computed() signals can track changes.
  private readonly _config = signal<WidgetGroupConfig | undefined>(undefined);

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _data = signal<RepeaterDataItem[] | null>(null);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_WIDGET_GROUP_MESSAGES, string>>>(null);

  readonly isLoading = this._isLoading.asReadonly();
  readonly data = this._data.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));

  /**
   * Computed: Check if widget is not configured (needs data source setup).
   */
  readonly isNotConfigured = computed(() => {
    const cfg = this._config();
    const dataSource = cfg?.dataSource;
    if (!dataSource) return true;
    if (dataSource.type !== 'repeaterQuery') return true;
    return !dataSource.queryRtId && !dataSource.ckTypeId;
  });

  /**
   * Computed: Generate child widget configs from data items
   */
  readonly childConfigs = computed(() => {
    const items = this._data();
    if (!items || items.length === 0) return [];

    return items.map((item, index) => this.createChildConfig(item, index));
  });

  /**
   * Computed: CSS grid template columns based on layout configuration
   */
  readonly gridTemplateColumns = computed(() => {
    const cfg = this._config();
    const layout = cfg?.layout ?? 'grid';
    const columns = cfg?.gridColumns ?? 4;
    const minWidth = cfg?.minChildWidth ?? 150;

    switch (layout) {
      case 'horizontal':
        return 'repeat(auto-fit, minmax(' + minWidth + 'px, 1fr))';
      case 'vertical':
        return '1fr';
      case 'grid':
      default:
        return `repeat(${columns}, 1fr)`;
    }
  });

  /**
   * Computed: Layout CSS class
   */
  readonly layoutClass = computed(() => {
    const cfg = this._config();
    return `layout-${cfg?.layout ?? 'grid'}`;
  });

  /**
   * Computed: Gap style
   */
  readonly gapStyle = computed(() => {
    const cfg = this._config();
    const gap = cfg?.gap ?? 8;
    return `${gap}px`;
  });

  ngOnInit(): void {
    this._config.set(this.config);
    this.loadData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config']) {
      this._config.set(this.config);
      if (!changes['config'].firstChange) {
        this.loadData();
      }
    }
  }

  refresh(): void {
    this.loadData();
  }

  private async loadData(): Promise<void> {
    const dataSource = this.config?.dataSource;

    // Validate configuration and set appropriate error messages
    if (!dataSource) {
      this._error.set({ text: 'noDataSource' });
      return;
    }

    if (dataSource.type !== 'repeaterQuery') {
      this._error.set({ text: 'invalidDataSource' });
      return;
    }

    if (!dataSource.queryRtId && !dataSource.ckTypeId) {
      this._error.set({ text: 'noQueryOrType' });
      return;
    }

    this._isLoading.set(true);
    this._error.set(null);

    try {
      const items = await this.dataService.fetchRepeaterData(dataSource);
      this._data.set(items);

      if (items.length === 0) {
        // Not an error, just no data - will show empty message
      }
    } catch (err) {
      console.error('Error loading Widget Group data:', err);
      this._error.set({ text: 'loadFailed' });
    } finally {
      this._isLoading.set(false);
    }
  }

  /**
   * Creates a child widget configuration from a data item.
   * Applies the template configuration and maps attributes.
   */
  private createChildConfig(item: RepeaterDataItem, index: number): AnyWidgetConfig {
    const template = this.config.childTemplate;
    const widgetType = template.widgetType;

    // Generate unique ID for the child widget
    const childId = `${this.config.id}-child-${index}`;

    // Resolve title template
    const title = this.resolveTemplate(template.titleTemplate, item) || formatMeshBoardMessage(this.texts().itemTitle, { number: index + 1 });
    const titles = this.resolveTemplates(template.titleTemplates, item);

    // Base config shared by all widget types
    const baseConfig = {
      id: childId,
      title,
      ...(titles !== undefined ? { titles } : {}),
      col: 1,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
      configurable: false
    };

    switch (widgetType) {
      case 'kpi':
        return this.createKpiChildConfig(baseConfig, item, template);
      case 'gauge':
        return this.createGaugeChildConfig(baseConfig, item, template);
      case 'entityCard':
        return this.createEntityCardChildConfig(baseConfig, item, template);
      default:
        // Fallback to KPI
        return this.createKpiChildConfig(baseConfig, item, template);
    }
  }

  /**
   * Creates a KPI widget config for a child widget.
   */
  private createKpiChildConfig(
    baseConfig: ChildBaseConfig,
    item: RepeaterDataItem,
    template: WidgetGroupConfig['childTemplate']
  ): KpiWidgetConfig {
    const staticConfig = template.staticConfig as Partial<KpiWidgetConfig> | undefined;
    const valueAttribute = template.attributeMappings.valueAttribute ?? 'value';

    // Create a static data source with the item's data as RuntimeEntityData
    const dataSource: StaticDataSource = {
      type: 'static',
      data: this.convertToRuntimeEntityData(item)
    };

    return {
      ...baseConfig,
      type: 'kpi',
      dataSource,
      valueAttribute,
      labelAttribute: template.attributeMappings.labelAttribute,
      prefix: staticConfig?.prefix,
      suffix: staticConfig?.suffix,
      ...childTextMaps(staticConfig),
      trend: staticConfig?.trend,
      icon: staticConfig?.icon,
      decimalPlaces: normalizeKpiDecimalPlaces(staticConfig?.decimalPlaces)
    };
  }

  /**
   * Creates a Gauge widget config for a child widget.
   */
  private createGaugeChildConfig(
    baseConfig: ChildBaseConfig,
    item: RepeaterDataItem,
    template: WidgetGroupConfig['childTemplate']
  ): GaugeWidgetConfig {
    const staticConfig = template.staticConfig as Partial<GaugeWidgetConfig> | undefined;
    const valueAttribute = template.attributeMappings.valueAttribute ?? 'value';

    // Create a static data source with the item's data as RuntimeEntityData
    const dataSource: StaticDataSource = {
      type: 'static',
      data: this.convertToRuntimeEntityData(item)
    };

    return {
      ...baseConfig,
      type: 'gauge',
      dataSource,
      gaugeType: staticConfig?.gaugeType ?? 'arc',
      valueAttribute,
      labelAttribute: template.attributeMappings.labelAttribute,
      min: staticConfig?.min ?? 0,
      max: staticConfig?.max ?? 100,
      ranges: staticConfig?.ranges,
      showLabel: staticConfig?.showLabel ?? true,
      prefix: staticConfig?.prefix,
      suffix: staticConfig?.suffix,
      ...childTextMaps(staticConfig),
      reverse: staticConfig?.reverse
    };
  }

  /**
   * Creates an Entity Card widget config for a child widget.
   */
  private createEntityCardChildConfig(
    baseConfig: ChildBaseConfig,
    item: RepeaterDataItem,
    template: WidgetGroupConfig['childTemplate']
  ): EntityCardWidgetConfig {
    const staticConfig = template.staticConfig as Partial<EntityCardWidgetConfig> | undefined;

    // For EntityCard, we can use a static data source with the entity data
    const dataSource: StaticDataSource = {
      type: 'static',
      data: this.convertToRuntimeEntityData(item)
    };

    return {
      ...baseConfig,
      type: 'entityCard',
      dataSource,
      showHeader: staticConfig?.showHeader ?? true,
      showAttributes: staticConfig?.showAttributes ?? true,
      attributeFilter: staticConfig?.attributeFilter,
      hideEmptyAttributes: staticConfig?.hideEmptyAttributes ?? false,
      headerColor: staticConfig?.headerColor
    };
  }

  /**
   * Converts a RepeaterDataItem to RuntimeEntityData format.
   */
  private convertToRuntimeEntityData(item: RepeaterDataItem): RuntimeEntityData {
    const attributes = Array.from(item.attributes.entries()).map(([key, value]) => ({
      attributeName: key,
      value
    }));

    return {
      rtId: item.rtId,
      ckTypeId: item.ckTypeId,
      rtWellKnownName: item.rtWellKnownName,
      attributes,
      associations: []
    };
  }

  /** The empty-state message in the host language (`emptyMessages`, else `emptyMessage`); '' = the default text. */
  emptyMessage(): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id})`, 'emptyMessages', this.config?.emptyMessage ?? '', this.config?.emptyMessages);
  }

  /** A child's header in the host language: its `titles` (from `titleTemplates`), else its `title`. */
  childTitle(child: AnyWidgetConfig): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id}) child "${child.title}"`, 'titleTemplates', child.title, child.titles);
  }

  /** `titleTemplates` with every text template resolved for the item; other entries are kept so the resolver reports them. */
  private resolveTemplates(templates: unknown, item: RepeaterDataItem): Record<string, string> | undefined {
    if (templates === undefined || templates === null) {
      return undefined;
    }
    if (typeof templates !== 'object' || Array.isArray(templates)) {
      return templates as Record<string, string>;
    }
    const resolved: Record<string, unknown> = {};
    for (const [culture, template] of Object.entries(templates as Record<string, unknown>)) {
      const text = typeof template === 'string' ? this.resolveTemplate(template, item) : template;
      if (text !== '' || template === '') resolved[culture] = text;
    }
    return resolved as Record<string, string>;
  }

  /**
   * Resolves a template string with variable substitution.
   * Supports $rtWellKnownName, $rtId, $ckTypeId, and $attributeName syntax.
   */
  private resolveTemplate(template: string | undefined, item: RepeaterDataItem): string {
    if (!template) return '';

    let resolved = template;

    // Replace built-in variables
    resolved = resolved.replace(/\$rtWellKnownName/g, item.rtWellKnownName ?? '');
    resolved = resolved.replace(/\$rtId/g, item.rtId);
    resolved = resolved.replace(/\$ckTypeId/g, item.ckTypeId);

    // Replace attribute references ($attributeName or ${attributeName})
    resolved = resolved.replace(/\$\{?([a-zA-Z_][a-zA-Z0-9_]*)\}?/g, (match, attrName) => {
      // Skip built-in variables already handled
      if (['rtWellKnownName', 'rtId', 'ckTypeId'].includes(attrName)) {
        return match.startsWith('${') ? '' : match;
      }

      const value = item.attributes.get(attrName);
      return value !== undefined ? String(value) : '';
    });

    return resolved.trim();
  }
}

interface ChildBaseConfig { id: string; title: string; titles?: Record<string, string>; col: number; row: number; colSpan: number; rowSpan: number; configurable: boolean }

function childTextMaps(staticConfig: Partial<KpiWidgetConfig | GaugeWidgetConfig> | undefined): Pick<KpiWidgetConfig, 'prefixes' | 'suffixes'> {
  return {
    ...(staticConfig?.prefixes !== undefined ? { prefixes: staticConfig.prefixes } : {}),
    ...(staticConfig?.suffixes !== undefined ? { suffixes: staticConfig.suffixes } : {})
  };
}
