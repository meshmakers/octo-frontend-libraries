import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SummaryCardWidgetConfig, SummaryCardTile, PersistentQueryCellSource, WidgetFilterConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { GetDashboardEntityDtoGQL } from '../../graphQL/getDashboardEntity';
import { DashboardDataService } from '../../services/meshboard-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import type { StreamDataScope } from '../../utils/stream-data-scope';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { QueryExecutorService, StreamDataExecutionArgs } from '../../services/query-executor.service';
import { extractPersistentQueryCellValue } from '../../utils/persistent-query-cell';
import { FieldFilterDto } from '@meshmakers/octo-services';
import { firstValueFrom } from 'rxjs';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { injectWidgetTextResolver, WidgetTextResolver } from '../../utils/meshboard-language';
import { WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { PagedReadIncompleteError, injectMmHostFormatLocale } from '@meshmakers/shared-ui';

/** Translation area of the summary card widget: keys `MM.OCTO_MESHBOARD.SUMMARY_CARD_WIDGET.<member>`. */
export const SUMMARY_CARD_WIDGET_I18N_AREA = 'SUMMARY_CARD_WIDGET';
/** English defaults of the summary card widget texts (mirrored in i18n/en.json). */
export const DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load data',
};

/** A loaded tile before formatting: the raw value, so a later format-locale switch re-formats it (AB#11195). */
interface LoadedTile extends Omit<TileValue, 'value'> {
  raw: unknown;
}

interface TileValue {
  id: string;
  label: string;
  labels?: Record<string, string>;
  value: string;
  prefix: string;
  prefixes?: Record<string, string>;
  suffix: string;
  suffixes?: Record<string, string>;
  color: string;
  fullWidth: boolean;
}

@Component({
  selector: 'mm-summary-card-widget',
  standalone: true,
  imports: [CommonModule, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  template: `
    <div class="summary-card-widget">
      @if (isNotConfigured()) {
        <mm-widget-not-configured></mm-widget-not-configured>
      } @else if (error()) {
        <div class="error-message">{{ error() }}</div>
      } @else {
        <div class="summary-grid" [style.--columns]="config.columns ?? 2">
          @for (tile of tileValues(); track tile.id) {
            <div class="tile" [class]="tile.color" [class.full-width]="tile.fullWidth">
              <div class="tile-value">
                {{ tileText(tile, 'prefixes', tile.prefix, tile.prefixes) }}{{ tile.value }}{{ tileText(tile, 'suffixes', tile.suffix, tile.suffixes) }}
              </div>
              <div class="tile-label">{{ tileText(tile, 'labels', tile.label, tile.labels) }}</div>
            </div>
          }
        </div>
      }
      @if (isLoading()) {
        <mm-widget-loading />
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

    .summary-card-widget {
      position: relative;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(var(--columns, 2), 1fr);
      gap: 8px;
      padding: 8px 12px;
      width: 100%;
    }

    .tile {
      text-align: center;
      padding: 12px 8px;
      border-radius: 6px;
      background: var(--mm-summary-tile-bg, var(--theme-bg-hover));
    }

    .tile-value {
      font-size: 1.5rem;
      font-weight: 700;
      color: inherit;
    }

    .tile-label {
      font-size: 0.7rem;
      margin-top: 4px;
      opacity: 0.6;
    }

    .tile.full-width { grid-column: 1 / -1; }

    .tile.primary .tile-value { color: var(--kendo-color-primary, #06b6d4); }
    .tile.success .tile-value { color: var(--kendo-color-success, #10b981); }
    .tile.warning .tile-value { color: var(--kendo-color-warning, #f59e0b); }
    .tile.error .tile-value { color: var(--kendo-color-error, #ef4444); }

    .error-message {
      text-align: center;
      padding: 16px;
      color: var(--kendo-color-error, #dc3545);
    }
  `]
})
export class SummaryCardWidgetComponent implements DashboardWidget<SummaryCardWidgetConfig, TileValue[]>, OnInit, OnChanges {
  protected readonly texts: Signal<typeof DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES>;
  private readonly entityGQL = inject(GetDashboardEntityDtoGQL);
  private readonly secretSafeNames = inject(SecretSafeAttributeNamesService);
  private readonly dataService = inject(DashboardDataService);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly widgetText: WidgetTextResolver;

  constructor() {
    this.texts = injectMeshBoardTexts(SUMMARY_CARD_WIDGET_I18N_AREA, DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES);
    this.widgetText = injectWidgetTextResolver();
  }

  @Input() config!: SummaryCardWidgetConfig;

  private readonly _isLoading = signal(false);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES, string>>>(null);
  /** Raw tile values of the last load; formatted in {@link tileValues}, never at load time (AB#11195). */
  private readonly _loadedTiles = signal<LoadedTile[]>([]);

  readonly isLoading = this._isLoading.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));
  /**
   * Tiles with their value formatted in the current format locale: a computed over the loaded raw values
   * and the format locale signal, so a language switch re-formats them without reloading data (AB#11195).
   */
  readonly tileValues = computed<TileValue[]>(() => {
    const locale = this.formatLocale() ?? WIDGET_NUMBER_LOCALE;
    return this._loadedTiles().map(({ raw, ...tile }) => ({ ...tile, value: this.formatValue(raw, locale) }));
  });
  readonly data = this.tileValues;

  isNotConfigured(): boolean {
    return !this.config?.tiles?.length;
  }

  /** A tile text in the host language: the per-language map, else the single text. */
  tileText(tile: TileValue, field: string, fallback: string, texts: unknown): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id}) tile "${tile.id}"`, field, fallback, texts);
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
    if (this.isNotConfigured()) return;

    this._isLoading.set(true);
    this._error.set(null);

    // Entity-selector scope (AB#7721): while a bound tile's scope is still
    // resolving, stay in the loading state and send no query at all; the view
    // refreshes the widget once the scope is known.
    if (this.config.tiles.some(tile => tile.persistentQuerySource
      && this.scopeOf(tile.persistentQuerySource).kind === 'pending')) {
      return;
    }

    try {
      // Cache entities by rtId to avoid duplicate fetches
      const entityCache = new Map<string, Map<string, unknown>>();

      const results = await Promise.all(
        this.config.tiles.map(tile => this.fetchTileValue(tile, entityCache))
      );

      const loadedTiles: LoadedTile[] = this.config.tiles.map((tile, i) => ({
        id: tile.id,
        label: tile.label,
        raw: results[i],
        prefix: tile.prefix ?? '',
        suffix: tile.suffix ?? '',
        ...(tile.labels !== undefined ? { labels: tile.labels } : {}),
        ...(tile.prefixes !== undefined ? { prefixes: tile.prefixes } : {}),
        ...(tile.suffixes !== undefined ? { suffixes: tile.suffixes } : {}),
        color: tile.color ?? 'default',
        fullWidth: tile.size === 'full'
      }));

      this._loadedTiles.set(loadedTiles);
    } catch (err) {
      // An incomplete paged read carries an English developer diagnostic: show the translated text (AB#6082 M8b).
      this._error.set(err instanceof Error && !(err instanceof PagedReadIncompleteError) ? err.message : { text: 'loadFailed' });
    } finally {
      this._isLoading.set(false);
    }
  }

  private async fetchTileValue(tile: SummaryCardTile, entityCache: Map<string, Map<string, unknown>>): Promise<unknown> {
    if (tile.persistentQuerySource) {
      return this.fetchPersistentQueryValue(tile.persistentQuerySource);
    }

    if (tile.entitySource) {
      const { rtId, ckTypeId, attributePath } = tile.entitySource;

      if (!entityCache.has(rtId)) {
        const attrs = await this.fetchEntityAttributes(rtId, ckTypeId);
        entityCache.set(rtId, attrs);
      }

      return entityCache.get(rtId)?.get(attributePath) ?? null;
    }

    if (tile.aggregationSource) {
      const query = {
        id: tile.id,
        ckTypeId: tile.aggregationSource.ckTypeId,
        aggregation: tile.aggregationSource.aggregation as 'count' | 'sum' | 'avg' | 'min' | 'max',
        attribute: tile.aggregationSource.attribute,
        filters: tile.aggregationSource.filters
      };
      const results = await this.dataService.fetchAggregations([query]);
      return results.get(tile.id) ?? null;
    }

    return null;
  }

  private async fetchPersistentQueryValue(source: PersistentQueryCellSource): Promise<unknown> {
    // Pending or empty scope (still resolving, nothing in scope or lookup failed,
    // AB#7721/AB#7725): no value, no query — never the persisted (unscoped) scope.
    // The view refreshes the widget once a pending scope is resolved.
    const scope = this.scopeOf(source);
    if (scope.kind === 'pending' || scope.kind === 'empty') {
      return null;
    }
    const result = await firstValueFrom(
      this.queryExecutor.execute(source.queryFamily, source.queryRtId, {
        fieldFilter: this.convertFiltersToDto(source.filters),
        streamDataArgs: this.buildStreamDataArgs(source),
        // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
        scopeRtIds: scope.kind === 'scoped' ? scope.rtIds : undefined
      })
    );
    return extractPersistentQueryCellValue(result, source);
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

  private async fetchEntityAttributes(rtId: string, ckTypeId: string): Promise<Map<string, unknown>> {
    // All non-secret attributes of the type (SECRET-safe, AB#5542); tiles pick by path.
    const attributeNames = await this.secretSafeNames.forCkType(ckTypeId);
    const result = await firstValueFrom(
      this.entityGQL.fetch({
        variables: { rtId, ckTypeId, attributeNames }
      })
    );

    const attrs = new Map<string, unknown>();
    const items = result.data?.runtime?.runtimeEntities?.items?.[0]?.attributes?.items ?? [];
    for (const item of items) {
      if (item?.attributeName) {
        attrs.set(item.attributeName, item.value);
      }
    }
    return attrs;
  }

  /**
   * Locale of numbers: the host's validated `MM_FORMAT_LOCALE` (AB#11195), else the fixed `de-AT`
   * ({@link WIDGET_NUMBER_LOCALE}), as before. `MESHBOARD_LANGUAGE` is deliberately no fallback here:
   * this widget never followed it.
   */
  private readonly formatLocale = injectMmHostFormatLocale();

  private formatValue(value: unknown, locale: string = this.formatLocale() ?? WIDGET_NUMBER_LOCALE): string {
    if (value == null) return '-';
    if (typeof value === 'number') {
      return value.toLocaleString(locale, {
        minimumFractionDigits: value % 1 !== 0 ? 1 : 0,
        maximumFractionDigits: 2
      });
    }
    return String(value);
  }
}
