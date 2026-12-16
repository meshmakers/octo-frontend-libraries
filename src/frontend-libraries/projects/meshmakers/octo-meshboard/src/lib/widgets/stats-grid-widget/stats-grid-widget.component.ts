import { Component, Input, OnInit, OnChanges, SimpleChanges, signal, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StatsGridWidgetConfig, AggregationDataSource, StatItem, PersistentQueryCellSource, WidgetFilterConfig } from '../../models/meshboard.models';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import type { StreamDataScope } from '../../utils/stream-data-scope';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { QueryExecutorService, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { extractPersistentQueryCellValue } from '../../utils/persistent-query-cell';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { firstValueFrom } from 'rxjs';
import { injectWidgetTextResolver, WidgetTextResolver } from '../../utils/meshboard-language';
import { injectMmHostFormatLocale } from '@meshmakers/shared-ui';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { WidgetErrorState, widgetErrorText } from '../widget.interface';

/** Translation area of the stats grid widget: keys `MM.OCTO_MESHBOARD.STATS_GRID_WIDGET.<member>`. */
export const STATS_GRID_WIDGET_I18N_AREA = 'STATS_GRID_WIDGET';
/** English defaults of the stats grid widget texts (mirrored in i18n/en.json). */
export const DEFAULT_STATS_GRID_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load stats',
};

export interface StatValue {
  label: string;
  /** `label` per culture code. */
  labels?: Record<string, string>;
  value: number | null;
  color: string;
  prefix?: string;
  prefixes?: Record<string, string>;
  suffix?: string;
  suffixes?: Record<string, string>;
  isLoading: boolean;
}

@Component({
  selector: 'mm-stats-grid-widget',
  standalone: true,
  imports: [CommonModule, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  templateUrl: './stats-grid-widget.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './stats-grid-widget.component.scss'
})
export class StatsGridWidgetComponent implements OnInit, OnChanges {
  protected readonly texts: Signal<typeof DEFAULT_STATS_GRID_WIDGET_MESSAGES>;
  private readonly dataService = inject(MeshBoardDataService);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly widgetText: WidgetTextResolver;

  constructor() {
    this.texts = injectMeshBoardTexts(STATS_GRID_WIDGET_I18N_AREA, DEFAULT_STATS_GRID_WIDGET_MESSAGES);
    this.widgetText = injectWidgetTextResolver();
  }

  @Input() config!: StatsGridWidgetConfig;

  private readonly _isLoading = signal(false);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_STATS_GRID_WIDGET_MESSAGES, string>>>(null);
  private readonly _statValues = signal<StatValue[]>([]);

  readonly isLoading = this._isLoading.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));
  readonly statValues = this._statValues.asReadonly();

  /**
   * Check if widget is not configured (needs stats configuration).
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    return !this.config?.stats?.length;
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

  private async loadData(): Promise<void> {
    // Skip loading if widget is not configured - isNotConfigured() handles the display
    if (this.isNotConfigured()) {
      return;
    }

    // Initialize stat values with loading state
    const initialValues: StatValue[] = this.config.stats.map(stat => ({
      label: stat.label,
      value: null,
      color: this.getColorClass(stat.color),
      prefix: stat.prefix,
      suffix: stat.suffix,
      ...statTextMaps(stat),
      isLoading: true
    }));
    this._statValues.set(initialValues);
    this._isLoading.set(true);
    this._error.set(null);

    // Entity-selector scope (AB#7721): while a bound stat's scope is still
    // resolving, stay in the loading state and send no query at all; the view
    // refreshes the widget once the scope is known.
    if (this.config.stats.some(stat => stat.persistentQuerySource
      && this.scopeOf(stat.persistentQuerySource).kind === 'pending')) {
      return;
    }

    try {
      // Runtime aggregation queries are only needed for stats WITHOUT a
      // per-stat persistent-query source — those run through the executor below.
      const dataSource = this.config.dataSource as AggregationDataSource;
      const aggregationQueries = dataSource?.type === 'aggregation' ? (dataSource.queries ?? []) : [];
      const aggregationResults = aggregationQueries.length > 0
        ? await this.dataService.fetchAggregations(aggregationQueries)
        : new Map<string, number>();

      // Resolve every stat's value (persistent-query stats execute in parallel).
      const updatedValues: StatValue[] = await Promise.all(
        this.config.stats.map(async stat => ({
          label: stat.label,
          value: await this.resolveStatValue(stat, aggregationResults),
          color: this.getColorClass(stat.color),
          prefix: stat.prefix,
          suffix: stat.suffix,
          ...statTextMaps(stat),
          isLoading: false
        }))
      );

      this._statValues.set(updatedValues);
    } catch (err) {
      this._error.set(err instanceof Error ? err.message : { text: 'loadFailed' });
      // Set all to error state
      this._statValues.set(initialValues.map(v => ({ ...v, value: null, isLoading: false })));
    } finally {
      this._isLoading.set(false);
    }
  }

  /**
   * Resolves a single stat's value: a per-stat persistent query (runtime or
   * stream-data) when configured, otherwise the runtime aggregation result.
   */
  private async resolveStatValue(stat: StatItem, aggregationResults: Map<string, number>): Promise<number | null> {
    if (stat.persistentQuerySource) {
      return this.loadPersistentQueryValue(stat.persistentQuerySource);
    }
    return aggregationResults.get(stat.queryId) ?? null;
  }

  private async loadPersistentQueryValue(source: PersistentQueryCellSource): Promise<number | null> {
    // Pending or empty scope (still resolving, nothing in scope or lookup failed,
    // AB#7721/AB#7725): no value, no query — never the persisted (unscoped) scope.
    // The view refreshes the widget once a pending scope is resolved.
    const scope = this.scopeOf(source);
    if (scope.kind === 'pending' || scope.kind === 'empty') {
      return null;
    }
    try {
      const result = await firstValueFrom(
        this.queryExecutor.execute(source.queryFamily, source.queryRtId, {
          fieldFilter: this.convertFiltersToDto(source.filters),
          streamDataArgs: this.buildStreamDataArgs(source),
          // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
          scopeRtIds: scope.kind === 'scoped' ? scope.rtIds : undefined
        })
      );
      return extractPersistentQueryCellValue(result, source);
    } catch (err) {
      console.error('Error loading stat persistent-query data:', err);
      return null;
    }
  }

  private scopeOf(source: PersistentQueryCellSource): StreamDataScope {
    return this.stateService.resolveStreamDataScope(source.entitySelectorId, source.queryFamily, source.ignoreTimeFilter);
  }

  private buildStreamDataArgs(source: PersistentQueryCellSource): StreamDataExecutionArgs | undefined {
    const timeArgs = this.stateService.resolveStreamDataTimeArgs(source.ignoreTimeFilter, source.timeShift);
    const rtIds = this.stateService.resolveStreamDataRtIds(source.entitySelectorId);
    if (!timeArgs && !rtIds) {
      return undefined;
    }
    return { ...timeArgs, rtIds };
  }

  private convertFiltersToDto(filters?: WidgetFilterConfig[]): FieldFilterDto[] | undefined {
    const variables = this.stateService.getVariables();
    return this.variableService.convertToFieldFilterDto(filters, variables) ?? undefined;
  }

  private getColorClass(color?: string): string {
    switch (color) {
      case 'mint': return 'stat-mint';
      case 'cyan': return 'stat-cyan';
      case 'violet': return 'stat-violet';
      case 'toffee': return 'stat-toffee';
      case 'lilac': return 'stat-lilac';
      case 'bubblegum': return 'stat-bubblegum';
      default: return 'stat-default';
    }
  }

  /**
   * Locale of the values: the host's validated `MM_FORMAT_LOCALE` (AB#11195), else the browser's, as
   * before. `MESHBOARD_LANGUAGE` is deliberately no fallback here: this widget never followed it.
   */
  private readonly formatLocale = injectMmHostFormatLocale();

  formatValue(stat: StatValue): string {
    if (stat.value === null) return '-';

    let formatted = stat.value.toLocaleString(this.formatLocale() ?? undefined);
    const prefix = this.statText(stat, 'prefixes', stat.prefix, stat.prefixes);
    const suffix = this.statText(stat, 'suffixes', stat.suffix, stat.suffixes);
    if (prefix) formatted = prefix + formatted;
    if (suffix) formatted = formatted + suffix;
    return formatted;
  }

  /** The stat label in the host language (`labels`, else `label`). */
  statLabel(stat: StatValue): string {
    return this.statText(stat, 'labels', stat.label, stat.labels);
  }

  private statText(stat: StatValue, field: string, fallback: string | undefined, texts: unknown): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id}) stat "${stat.label}"`, field, fallback ?? '', texts);
  }

  get gridColumns(): number {
    return this.config?.columns ?? 3;
  }
}

function statTextMaps(stat: StatItem): Pick<StatValue, 'labels' | 'prefixes' | 'suffixes'> {
  return {
    ...(stat.labels !== undefined ? { labels: stat.labels } : {}),
    ...(stat.prefixes !== undefined ? { prefixes: stat.prefixes } : {}),
    ...(stat.suffixes !== undefined ? { suffixes: stat.suffixes } : {})
  };
}
