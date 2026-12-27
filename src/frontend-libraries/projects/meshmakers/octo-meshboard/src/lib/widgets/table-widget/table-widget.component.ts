import { Component, Input, OnChanges, SimpleChanges, ViewChild, inject, signal, computed, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TableWidgetConfig, PersistentQueryDataSource, RuntimeEntityDataSource, TableColumnStatusIconMapping, TableColumn, TableValueMarkerConfig } from '../../models/meshboard.models';
import { DashboardWidget } from '../widget.interface';
import { ListViewComponent, TableColumn as ListViewTableColumn, StatusMapping, MmListRowAction, MmListRowActionEvent, MM_ACTION_ICONS, injectMmFormatLocale } from '@meshmakers/shared-ui';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { formatTableCellValue } from '../../utils/meshboard-datetime';
import { TableWidgetDataSourceDirective, QueryColumn } from './table-widget-data-source.directive';
import { injectMeshBoardMessages } from '../../utils/meshboard-messages';
import { MESHBOARD_LABEL_RESOLVER, resolveMeshBoardLabel } from '../../utils/meshboard-labels';
import { createWidgetTextResolver, injectMeshBoardFormatLocale, injectMeshBoardLanguage, WidgetTextResolver } from '../../utils/meshboard-language';
import {
  TableColumnLabelProblems,
  emptyLabelProblems,
  formatUnlabelledValue,
  generatedColumnTitle,
  hasLabelProblems,
  isGeneratedColumnTitle,
  resolveColumnTitle,
  resolveValueLabels
} from './table-column-labels';
import { TableValueLabelCellComponent } from './table-value-label-cell.component';
import { MESHBOARD_TABLE_ROW_ACTION_HANDLER } from '../../utils/meshboard-table-row-action';
import { TableValueMarkerCellComponent } from './table-value-marker-cell.component';
import { SVGIcon, checkCircleIcon, xCircleIcon, exclamationCircleIcon, questionCircleIcon, minusCircleIcon, warningTriangleIcon, circleIcon } from '@progress/kendo-svg-icons';

const ICON_MAP: Record<string, SVGIcon> = {
  'check-circle': checkCircleIcon,
  'x-circle': xCircleIcon,
  'exclamation-circle': exclamationCircleIcon,
  'warning-triangle': warningTriangleIcon,
  'minus-circle': minusCircleIcon,
  'question-circle': questionCircleIcon,
  'circle': circleIcon,
};

function resolveStatusMapping(config: Record<string, TableColumnStatusIconMapping>, tooltipOf: (key: string, mapping: TableColumnStatusIconMapping) => string): StatusMapping {
  return Object.fromEntries(
    Object.entries(config).map(([key, val]) => [
      key,
      { icon: ICON_MAP[val.icon] ?? questionCircleIcon, tooltip: tooltipOf(key, val), color: val.color }
    ])
  );
}

/** Id of the configured row action in `mm-list-view` (AB#7728). */
const ROW_ACTION_ID = 'meshboardRowAction';

/** Per-instance fallback for the warning key of widgets without an id. */
let nextTableWidgetInstance = 0;

/** Short, stable hash of a text (FNV-1a, base 36) for warning keys. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** A row's value for a column field, read like `mm-list-view` does (flat key first, then nested path). */
function readCellValue(item: unknown, field: string): unknown {
  if (item === null || typeof item !== 'object') {
    return undefined;
  }
  const row = item as Record<string, unknown>;
  if (!field.includes('.') || row[field] !== undefined) {
    return row[field];
  }
  let value: unknown = row;
  for (const key of field.split('.')) {
    if (value === null || value === undefined || typeof value !== 'object') {
      return undefined;
    }
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** Turns a column into a marker column (AB#7728): icon + tooltip when the value is above zero. */
function withValueMarker(column: ListViewTableColumn, marker: TableValueMarkerConfig, tooltip: string): ListViewTableColumn {
  const icon = ICON_MAP[marker.icon ?? ''] ?? exclamationCircleIcon;
  return {
    ...column,
    dataType: 'component',
    formatter: undefined,
    // The marker brings its own tooltip; no raw-value cell title over it (AB#6168).
    cellTitle: undefined,
    format: undefined,
    cellComponent: TableValueMarkerCellComponent,
    cellInputs: (row: unknown) => ({
      value: readCellValue(row, column.field),
      icon,
      tooltip,
      color: marker.color,
      showValue: marker.showValue === true
    })
  };
}

@Component({
  selector: 'mm-table-widget',
  standalone: true,
  imports: [
    CommonModule,
    ListViewComponent,
    TableWidgetDataSourceDirective
  ],
  template: `
    <div class="table-widget">
      @if (hasValidConfig()) {
        <mm-list-view
          mmTableWidgetDataSource
          #dataSource="mmTableWidgetDataSource"
          [config]="config"
          [columns]="listViewColumns()"
          [pageSize]="config.pageSize ?? 10"
          [sortable]="config.sortable ?? false"
          [rowFilterEnabled]="false"
          [searchTextBoxEnabled]="false"
          [selectable]="{ enabled: false }"
          [showRowCheckBoxes]="false"
          [showRowSelectAllCheckBox]="false"
          [rowIsClickable]="false"
          [rowActions]="rowActions()"
          [actionsColumnWidth]="90"
          [messages]="texts().tableList"
          (rowAction)="onRowAction($event)"
          [class.table-widget-single-page]="dataSource.fitsOnOnePage()"
          (queryColumnsLoaded)="onQueryColumnsLoaded($event)">
        </mm-list-view>
      } @else {
        <div class="no-config-overlay">
          <span>{{ texts().tableNotConfigured }}</span>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /*
     * The tile height is fixed in px (rowSpan x rowHeight), while the toolbar, column header and pager
     * are sized in rem and grow with the Studio density (AB#11810). The widget is a size container, so
     * the toolbar can give way in a low tile; the threshold is in rem and scales with the density, too.
     */
    .table-widget {
      height: 100%;
      width: 100%;
      display: flex;
      flex-direction: column;
      container-type: size;
      container-name: mm-table-widget;
    }

    /*
     * The banner zone (also legacy chromeless widgets without a zone) gives the widget no fixed height:
     * there the table must grow with its rows. A size container would collapse it to 0 px, so the
     * widget is no size container there and the low-tile rule below never applies (AB#11810).
     */
    :host-context(.banner-zone-item) .table-widget {
      container-type: normal;
    }

    .no-config-overlay {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--kendo-color-subtle, #6c757d);
      font-style: italic;
    }

    :host ::ng-deep mm-list-view {
      flex: 1 1 auto;
      min-height: 0;
      height: 100%;
    }

    :host ::ng-deep .k-grid {
      height: 100%;
    }

    /* Every row fits on one page: the pager would only show "1 of 1" (AB#11810). */
    mm-list-view.table-widget-single-page ::ng-deep .k-grid-pager {
      display: none;
    }

    /*
     * Too low for toolbar, header, pager and a few rows: the row area wins over the export and
     * refresh commands, and header and data cells drop to a compact vertical padding, so one row fits
     * under the column header in a three-row tile at extra large (AB#11810).
     * 14rem = 196 px at the default density, 252 px at extra large.
     */
    @container mm-table-widget (max-height: 14rem) {
      :host ::ng-deep .k-grid-toolbar {
        display: none;
      }

      :host ::ng-deep .k-grid .k-table-th,
      :host ::ng-deep .k-grid .k-table-td {
        padding-block: 0.25rem;
      }
    }
  `]
})
export class TableWidgetComponent implements DashboardWidget<TableWidgetConfig, Record<string, unknown>[]>, OnChanges {
  @Input() config!: TableWidgetConfig;

  @ViewChild('dataSource') dataSource?: TableWidgetDataSourceDirective;

  private readonly stateService = inject(MeshBoardStateService);
  /** Host texts (`MESHBOARD_MESSAGES`, AB#5622): list texts (empty state, pager, toolbar) and the placeholder. */
  protected readonly texts = injectMeshBoardMessages();
  /** Host translation of enum cell values (`MESHBOARD_LABEL_RESOLVER`, AB#5622); absent = raw text. */
  private readonly labelResolver = inject(MESHBOARD_LABEL_RESOLVER, { optional: true });
  /** Host handler of the configured row action (`MESHBOARD_TABLE_ROW_ACTION_HANDLER`, AB#7728); absent = no action. */
  private readonly rowActionHandler = inject(MESHBOARD_TABLE_ROW_ACTION_HANDLER, { optional: true });
  /** CK value type per derived column field (persistent queries), for the label resolver. */
  private readonly _queryColumnValueTypes = signal<ReadonlyMap<string, string>>(new Map());
  /** Host UI language (`MESHBOARD_LANGUAGE`, AB#7655) for column `titles` / `valueLabels`; `null` = `title` / raw texts. */
  private readonly language: Signal<string | null>;
  /** Locale of date-time cells: `MM_FORMAT_LOCALE`, else the host language (AB#11195). */
  private readonly formatLocale = injectMeshBoardFormatLocale();
  /** Row action label, marker and status tooltips in the host language. */
  private readonly widgetText: WidgetTextResolver;

  private subject(): string {
    return `widget "${this.config?.title}" (${this.config?.id})`;
  }
  /**
   * Problems already warned about (`<widget id or instance>|<field>|<problem hash>`), so a bad config
   * logs once, not on every language change, while a new problem after a config edit is reported again.
   */
  private readonly warnedColumns = new Set<string>();
  /** Fallback warning key of a widget without an id. */
  private readonly instanceKey = `#${++nextTableWidgetInstance}`;
  /**
   * Locale for the `number` / `date` rendering of unlabelled values in value-label columns: the
   * host's `MM_FORMAT_LOCALE`, else `LOCALE_ID` (AB#11195).
   */
  private readonly locale = injectMmFormatLocale();
  /**
   * Bumped on every `config` change: `config` is a plain `@Input`, so the computeds that read it
   * depend on this signal to pick up a new config on the same widget instance (AB#7655).
   */
  private readonly _configVersion = signal(0);

  constructor() {
    // Assigned here, not as a field initialiser: relative-import initialisers break under the Vitest runner (CLAUDE.md).
    this.language = injectMeshBoardLanguage();
    this.widgetText = createWidgetTextResolver(this.language);
  }

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _data = signal<Record<string, unknown>[]>([]);
  private readonly _error = signal<string | null>(null);

  readonly isLoading = this._isLoading.asReadonly();
  readonly data = this._data.asReadonly();
  readonly error = this._error.asReadonly();

  /** Signal to track query columns from data source (for persistent queries) */
  private readonly _queryColumnsForView = signal<ListViewTableColumn[]>([]);

  /**
   * Called when the data source emits queryColumnsLoaded event.
   * Updates the view columns directly from the emitted columns.
   */
  onQueryColumnsLoaded(columns: QueryColumn[]): void {
    if (columns.length > 0) {
      this._queryColumnValueTypes.set(new Map(columns.map(col => [col.attributePath, col.attributeValueType])));
      this._queryColumnsForView.set(columns.map(col => ({
        field: col.attributePath,
        displayName: generatedColumnTitle(col.attributePath),
        dataType: 'text' as const
      })));
    }
  }

  /**
   * Converts TableWidgetConfig columns to ListViewComponent TableColumn format.
   * For persistent queries, uses dynamically derived columns from the query response.
   */
  readonly listViewColumns = computed((): ListViewTableColumn[] => {
    // A new config on the same instance recomputes the columns (titles, valueLabels, columns).
    this._configVersion();
    // Read the board's timezone mode so datetime cells (e.g. archive
    // window_start/window_end, which arrive as raw ISO-8601 strings) render on
    // the same basis the time filter is computed on. Reading it here makes the
    // columns recompute when the mode changes.
    const mode = this.stateService.timeZoneMode();
    const locale = this.formatLocale();
    // Only plain-text columns get the datetime formatter — columns the user
    // explicitly typed ('date', 'numeric', 'iso8601', …) keep their own
    // rendering, and any value that is not an ISO-8601 date-time passes through
    // unchanged. Derived stream-data columns are all 'text', so they're covered.
    //
    // With a host label resolver (AB#5622) string cells of those columns are offered to it as
    // well (enum values such as `PAID` → "Bezahlt"); columns whose query value type is known and
    // not an enum are skipped. Without a resolver the formatter is unchanged.
    //
    // Columns named in `labelFields` (AB#7728) opt in: any column type, string and number cells.
    const resolver = this.labelResolver;
    const dataSource = this.config?.dataSource;
    const ckTypeId = dataSource?.type === 'runtimeEntity' ? (dataSource as RuntimeEntityDataSource).ckTypeId || undefined : undefined;
    const valueTypes = this._queryColumnValueTypes();
    const labelFields = new Set(this.config?.labelFields ?? []);
    const withDateFormatter = (column: ListViewTableColumn): ListViewTableColumn => {
      const isPlainText = !column.dataType || column.dataType === 'text';
      const optedIn = !!resolver && labelFields.has(column.field);
      if ((!isPlainText && !optedIn) || column.formatter) {
        return column;
      }
      const valueType = valueTypes.get(column.field) || undefined;
      const translate = !!resolver && (optedIn || !valueType || /ENUM/i.test(valueType));
      if (!translate) {
        return { ...column, formatter: (value: unknown) => formatTableCellValue(value, mode, locale) };
      }
      // String cells as before; numeric cells when the query reports an enum value type
      // (numeric enum codes, AB#7655) or the column opted in via `labelFields` (AB#7728).
      // The resolver gets the number as string. `null` = the cell is not offered to the resolver.
      const resolveLabel = (value: unknown, text: string): string | null => {
        const isOfferedNumber = typeof value === 'number' && Number.isFinite(value) && (optedIn || (!!valueType && /ENUM/i.test(valueType)));
        if (!isOfferedNumber && (typeof value !== 'string' || value === '')) {
          return null;
        }
        return resolveMeshBoardLabel(resolver, {
          kind: 'tableCell',
          ...(ckTypeId ? { ckTypeId } : {}),
          attribute: column.field,
          value: String(value),
          ...(valueType ? { valueType } : {}),
          defaultText: text
        });
      };
      // The cell text and its tooltip of one cell are rendered right after each other: the second of the two
      // calls reuses the first one's resolution instead of asking the resolver again. The entry is used
      // once, so the next render (e.g. after a language switch) resolves afresh.
      let last: { value: unknown; text: string; label: string | null } | null = null;
      const resolveCell = (value: unknown): { text: string; label: string | null } => {
        if (last && Object.is(last.value, value)) {
          const hit = last;
          last = null;
          return hit;
        }
        const text = formatTableCellValue(value, mode, locale);
        last = { value, text, label: resolveLabel(value, text) };
        return last;
      };
      return {
        ...column,
        formatter: (value: unknown) => {
          const { text, label } = resolveCell(value);
          return label ?? text;
        },
        // The original identifier as tooltip (AB#6168) when the resolver shows a label for it.
        // Evaluated on render like the formatter, so it stays the raw value across a language switch.
        cellTitle: (item: unknown) => {
          const value = readCellValue(item, column.field);
          const { text, label } = resolveCell(value);
          return label !== null && label !== text && label !== String(value) ? String(value) : null;
        }
      };
    };

    // Marker columns (AB#7728) replace the cell content of their field, after all other formatting.
    const markers = new Map((this.config?.valueMarkers ?? []).filter(m => !!m?.field).map(m => [m.field, m]));
    const withMarker = (column: ListViewTableColumn): ListViewTableColumn => {
      const marker = markers.get(column.field);
      return marker
        ? withValueMarker(column, marker, this.widgetText(`${this.subject()} marker "${marker.field}"`, 'tooltips', marker.tooltip ?? '', marker.tooltips))
        : column;
    };

    // If explicit columns are configured, use them (works for both data source types).
    // Header texts and value labels follow the host language (AB#7655); reading the
    // language signal here re-labels the columns without refetching data.
    if (this.config?.columns && this.config.columns.length > 0) {
      const language = this.language();
      const textFormatter = (value: unknown): string => formatTableCellValue(value, mode, locale);
      return this.config.columns.map(col => {
        const problems: TableColumnLabelProblems = emptyLabelProblems();
        const base: ListViewTableColumn = {
          field: col.field,
          displayName: this.localizedColumnTitle(col.field, resolveColumnTitle(col, language, problems), col.title, ckTypeId),
          dataType: (col.dataType ?? 'text') as ListViewTableColumn['dataType'],
          width: col.width,
          ...(col.format ? { format: col.format } : {}),
          ...(col.statusMapping ? {
            statusMapping: resolveStatusMapping(col.statusMapping, (key, mapping) =>
              this.widgetText(`${this.subject()} column "${col.field}" status "${key}"`, 'tooltips', mapping.tooltip ?? '', mapping.tooltips))
          } : {})
        };
        const labels = resolveValueLabels(col, language, problems);
        if (labels && (col.statusMapping || col.dataType === 'statusIcons')) {
          // valueLabels together with statusMapping (status icons) is not supported: the labels win.
          problems.statusMappingIgnored = true;
        }
        this.warnOnce(col, problems);
        if (!labels) {
          return withMarker(withDateFormatter(base));
        }
        // valueLabels win over the label resolver: a plain-text cell with the label (and its optional
        // colour); an unmapped value keeps the column's dataType / format rendering; empty for null.
        return withMarker({
          ...base,
          dataType: 'component',
          cellComponent: TableValueLabelCellComponent,
          cellInputs: (item: unknown) => {
            const value = readCellValue(item, col.field);
            if (value === null || value === undefined || value === '') {
              return { text: '' };
            }
            const label = labels.get(String(value));
            return label
              ? { text: label.text, color: label.color }
              : { text: formatUnlabelledValue(value, col, this.locale(), textFormatter) };
          }
        });
      });
    }

    // For persistent query without explicit columns, use derived columns
    if (this.config?.dataSource?.type === 'persistentQuery') {
      const queryColumns = this._queryColumnsForView();
      if (queryColumns.length > 0) {
        // Derived headers are always the generated default: the CK label of the current language (AB#6168).
        return queryColumns.map(column => withMarker(withDateFormatter({
          ...column,
          displayName: this.localizedColumnTitle(column.field, column.displayName ?? column.field, column.displayName ?? column.field)
        })));
      }
      return [];
    }

    return [];
  });

  /**
   * The configured row action (AB#7728) — offered only when the host handles it and the board
   * author gave it a label. Recomputed per call; `mm-list-view` caches per row on reference change.
   */
  private _rowActionsKey: string | null = null;
  private _rowActions: MmListRowAction[] = [];

  rowActions(): MmListRowAction[] {
    const label = this.rowActionHandler && this.config?.rowAction?.label?.trim()
      // i18n-raw-ok: subject of the resolver's developer console warning, not UI
      ? this.widgetText(`${this.subject()} row action`, 'labels', this.config.rowAction.label.trim(), this.config.rowAction.labels).trim()
      : '';
    if (label !== this._rowActionsKey) {
      this._rowActionsKey = label;
      this._rowActions = label ? [{ id: ROW_ACTION_ID, label, icon: MM_ACTION_ICONS.view }] : [];
    }
    return this._rowActions;
  }

  /** Hands the triggered row to the host (AB#7728). Handler errors are logged, never rethrown. */
  async onRowAction(event: MmListRowActionEvent): Promise<void> {
    const handler = this.rowActionHandler;
    const label = this.config?.rowAction?.label?.trim();
    if (event.id !== ROW_ACTION_ID || !handler || !label) {
      return;
    }
    try {
      await handler({
        widgetId: this.config.rtId ?? this.config.id,
        widgetTitle: this.config.title,
        meshBoardRtId: this.stateService.persistedMeshBoardId(),
        actionLabel: label,
        row: { ...(event.row as Record<string, unknown>) }
      });
    } catch (error) {
      console.error('octo-meshboard: the table row action handler failed', error);
    }
  }

  /**
   * Checks if the widget has a valid configuration.
   * Supports both runtimeEntity and persistentQuery data sources.
   */
  hasValidConfig(): boolean {
    if (!this.config?.dataSource) return false;

    const dataSource = this.config.dataSource;

    if (dataSource.type === 'runtimeEntity') {
      return !!(dataSource.ckTypeId && this.config.columns?.length > 0);
    }

    if (dataSource.type === 'persistentQuery') {
      return !!(dataSource as PersistentQueryDataSource).queryRtId;
    }

    return false;
  }

  /**
   * Checks if columns are ready to be displayed.
   * For persistent queries, columns are derived from the query response.
   * Returns true once columns are available.
   */
  readonly columnsReady = computed((): boolean => {
    this._configVersion();
    if (!this.config?.dataSource) return false;

    if (this.config.dataSource.type === 'persistentQuery') {
      // For persistent query, wait until columns are loaded from query response
      return this._queryColumnsForView().length > 0;
    }

    // For runtime entity, columns come from config
    return (this.config.columns?.length ?? 0) > 0;
  });

  /**
   * Logs one console warning per widget, column and set of problems for ignored `titles` /
   * `valueLabels` entries (unknown culture keys, malformed titles or value labels, `valueLabels`
   * together with `statusMapping`, AB#7655). The table still renders. The key carries a hash of the
   * problem list, so a different problem after a config edit is reported again; widgets without an
   * id use a per-instance key.
   */
  private warnOnce(column: TableColumn, problems: TableColumnLabelProblems): void {
    if (!hasLabelProblems(problems)) {
      return;
    }
    const parts: string[] = [];
    const quoted = (keys: string[]): string => keys.map(k => `"${k}"`).join(', ');
    if (problems.unknownCultureKeys.length > 0) {
      parts.push(`unknown culture keys ${quoted(problems.unknownCultureKeys)}`);
    }
    if (problems.malformedTitleKeys && problems.malformedTitleKeys.length > 0) {
      parts.push(`malformed titles entries ${quoted(problems.malformedTitleKeys)}`);
    }
    if (problems.malformedValueKeys.length > 0) {
      parts.push(`malformed valueLabels entries ${quoted(problems.malformedValueKeys)}`);
    }
    if (problems.statusMappingIgnored) {
      parts.push('statusMapping (valueLabels together with status icons are not supported; the labels are shown)');
    }
    const key = `${this.config?.id || this.instanceKey}|${column.field}|${shortHash(parts.join(';'))}`;
    if (this.warnedColumns.has(key)) {
      return;
    }
    this.warnedColumns.add(key);
    console.warn(
      `octo-meshboard: table widget "${this.config?.title ?? ''}" (${this.config?.id ?? ''}), column "${column.field}": ignoring ${parts.join('; ')}`
    );
  }

  /**
   * Header of a column (AB#6168, seed-text rule): while the header is the stored `title` and that title is
   * still the generated English default of the field, the host label resolver is asked for the attribute's
   * label in the current language (`kind: 'columnTitle'`). A `titles` translation, a title the user changed,
   * no resolver or no label keep the header as it is. English shows the label too (sentence case, the same
   * text as the query builder, AB#6082 M8), not the generated Title Case.
   * Called inside `listViewColumns`, so the header follows a language switch.
   */
  private localizedColumnTitle(field: string, header: string, storedTitle: string, ckTypeId?: string): string {
    if (!this.labelResolver || header !== storedTitle || !isGeneratedColumnTitle(field, storedTitle)) {
      return header;
    }
    const label = resolveMeshBoardLabel(this.labelResolver, {
      kind: 'columnTitle',
      ...(ckTypeId ? { ckTypeId } : {}),
      attribute: field,
      value: field,
      defaultText: storedTitle
    }).trim();
    return label === '' ? header : label;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config']) {
      this._configVersion.update(version => version + 1);
    }
    if (changes['config'] && !changes['config'].firstChange) {
      // Clear cached query columns when config changes (for persistent queries)
      if (this.config?.dataSource?.type === 'persistentQuery') {
        this._queryColumnsForView.set([]);
        this._queryColumnValueTypes.set(new Map());
      }
      // Defer refresh to next microtask to allow Angular to propagate config to directive
      Promise.resolve().then(() => this.refresh());
    }
  }

  refresh(): void {
    if (this.dataSource) {
      // Clear query columns in directive before fetching new data
      this.dataSource.clearQueryColumns();
      // Returns to page 1 when a variable, filter, time filter or scope changed (AB#8801).
      this.dataSource.refetch();
    }
  }
}
