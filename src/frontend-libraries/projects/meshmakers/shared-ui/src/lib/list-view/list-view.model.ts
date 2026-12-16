import {InjectionToken, Type} from '@angular/core';
import {SVGIcon} from '@progress/kendo-svg-icons';

/**
 * Mapping configuration for a single status value to its visual representation
 */
export interface StatusIconMapping {
  /** The Kendo SVG icon to display */
  icon: SVGIcon;
  /** Tooltip text shown on hover */
  tooltip: string;
  /** Optional CSS color for the icon (e.g., 'green', '#28a745', 'var(--success-color)') */
  color?: string;
}

/**
 * Maps enum/status values to their icon representations
 * Key is the enum value (e.g., 'OK', 'MAINTENANCE'), value is the visual config
 */
export type StatusMapping = Record<string, StatusIconMapping>;

/**
 * Configuration for a single field in a multi-field status icons column
 */
export interface StatusFieldConfig {
  /** The field name in the data object */
  field: string;
  /** Mapping of field values to icons */
  statusMapping: StatusMapping;
}

/**
 * Visual configuration for one possible value in a `badge` column. Lets host apps map enum-style
 * cell values onto a tinted text pill — e.g. health states, lifecycle statuses, severity levels —
 * without forcing every consumer to roll their own custom cell template.
 */
export interface BadgeMapping {
  /** Foreground text colour (CSS colour). Defaults to the host theme's `--badge-text-default`. */
  color?: string;
  /** Background colour (CSS colour). Defaults to the host theme's `--badge-bg-default`. */
  backgroundColor?: string;
  /** Border colour. Defaults to the resolved background. */
  borderColor?: string;
  /** Optional tooltip shown on hover. */
  tooltip?: string;
  /** Override the displayed label. When omitted, the cell renders the raw field value. */
  label?: string;
}

/** Maps an enum-style cell value to its badge appearance. Keys compared with the raw value via String(). */
export type BadgeMappingTable = Record<string, BadgeMapping>;

export interface TableColumn {
  displayName?: string | null;
  field: string;
  /**
   * How the cell renders and filters. `booleanIcon` (AB#5623) shows a boolean as a check / x icon
   * named "<column>: Yes|No" for screen readers (`role="img"` + `aria-label`, texts from
   * `messages.booleanYes` / `booleanNo`) and filters like `boolean`; see {@link booleanIcons}.
   */
  dataType?: 'text' | 'numeric' | 'numericRange' | 'boolean' | 'booleanIcon' | 'date' | 'iso8601' | 'bytes' | 'statusIcons' | 'cronExpression' | 'progressBar' | 'badge' | 'component';
  format?: string;
  /**
   * Column width in pixels. If not set, the column will auto-size.
   */
  width?: number;
  /**
   * Minimum width in pixels for auto-sized columns (columns without `width`).
   * Without it, fixed-width siblings can squeeze an auto column to zero on narrow
   * viewports. When the available space per auto column drops below this value, the
   * column is pinned to `minWidth` and the grid overflows into a horizontal scrollbar
   * instead of collapsing the column. Also applied as the Kendo `minResizableWidth`,
   * so user resizing cannot shrink the column below it either.
   */
  minWidth?: number;
  /**
   * Hides the column while the list view is narrower than this many pixels.
   * Measured against the component's own width (not the browser viewport), so the
   * column set also adapts when surrounding layout (drawer, split panes) takes space.
   * Use it to declare column priority: give low-value detail columns a breakpoint so
   * the identifying columns keep their room on small screens.
   */
  hideBelow?: number;
  /**
   * Horizontal alignment of the column's header and cells. Defaults to the
   * grid's start alignment. Amount and quantity columns should be `'right'`:
   * right-aligned figures line up on the decimal separator so magnitudes can
   * be compared down the column, and the cell additionally renders with
   * tabular (fixed-width) digits so the digits themselves line up too.
   */
  align?: 'left' | 'center' | 'right';
  /**
   * Status mapping for single-field statusIcons columns.
   * Use this when the column displays icons for a single field.
   */
  statusMapping?: StatusMapping;
  /**
   * Configuration for multi-field statusIcons columns.
   * Use this when multiple fields should be displayed as icons in a single column.
   * When set, 'field' is ignored and each entry in 'statusFields' defines its own field.
   */
  statusFields?: StatusFieldConfig[];
  /**
   * Whether sorting is enabled for this column.
   * When not set, inherits from the grid-level sortable setting.
   * Set to false to disable sorting for computed or client-side-only columns.
   */
  sortable?: boolean;
  /**
   * Whether filtering is enabled for this column.
   * When not set, defaults to true (filterable).
   * Set to false to hide the filter cell for this column when row filtering is active.
   */
  filterable?: boolean;
  /**
   * Default filter operator for the row filter.
   * For numeric columns, defaults to 'eq'. Set to 'gte' for range-style filtering.
   */
  filterOperator?: string;
  /**
   * Dropdown filter options for the row filter.
   * When set, the column's row filter renders a dropdown instead of a text input.
   * Each option has a display text and a value used for filtering.
   */
  filterOptions?: { text: string; value: string }[];
  /**
   * Mapping of raw cell values to badge appearances (only consulted for `dataType: 'badge'`).
   * Values not in the mapping fall back to the neutral default badge styling, so callers don't
   * have to handle every possible enum value explicitly.
   */
  badgeMapping?: BadgeMappingTable;
  /**
   * When true, values without a `badgeMapping` entry render an empty cell instead of the
   * neutral raw-value pill (only consulted for `dataType: 'badge'`). Use for flag-style
   * columns where only some values carry a badge — e.g. a boolean marker column that shows
   * a pill for `true` and nothing (rather than a "false" pill) for `false`.
   */
  badgeHideUnmapped?: boolean;
  /**
   * Icons of a `booleanIcon` column (AB#5623). Default: a check for `true`, an x for `false`.
   * Set `false: null` to leave `false` cells empty (flag columns); `null` / `undefined` values
   * always render an empty cell. Colours default to the theme tokens
   * `--mm-list-boolean-true-color` / `--mm-list-boolean-false-color`.
   */
  booleanIcons?: BooleanIconMapping;
  /**
   * Optional callback that produces the cell's display string.
   * When set, this overrides the default rendering selected by `dataType`.
   * Filter/sort behaviour still follow `dataType` and the underlying `field` value,
   * so sorting on a numeric column with a currency formatter still sorts numerically.
   *
   * @example
   * ```ts
   * { field: 'grossTotal', dataType: 'numeric',
   *   formatter: (value) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' })
   *     .format(Number(value)) }
   * ```
   */
  formatter?: (value: unknown, item: unknown) => string;
  /**
   * Optional callback that produces a native `title` tooltip for the cell of a row (AB#6168), e.g. the
   * raw identifier behind a translated enum label. Called on every render, like {@link formatter}, so
   * the tooltip follows a language switch. A non-empty string wins over the `truncate` tooltip;
   * `null`, `undefined` or `''` fall back to it (no `title` without `truncate`). Grid cells and card-mode
   * lines show it; CSV, Excel and PDF exports ignore it.
   */
  cellTitle?: (item: unknown) => string | null | undefined;
  /**
   * When true, cell content is rendered on a single line and clipped with an ellipsis.
   * The full value is exposed via a native `title` tooltip on hover, so long strings
   * (e.g. error messages, log lines) stay readable without bloating row heights.
   * Intended for text-style cells; has no visual effect on columns whose content is
   * already a fixed-size widget (statusIcons, progressBar, badge, …).
   */
  truncate?: boolean;
  /**
   * Standalone component to instantiate inside the cell for `dataType: 'component'` columns.
   * The grid renders the component via `*ngComponentOutlet`, with `cellInputs` supplying
   * its `@Input()` bindings per row. Use this when the cell needs internal state
   * (polling, async data, animation) that a static formatter cannot provide.
   */
  cellComponent?: Type<unknown>;
  /**
   * Builds the `@Input()` bindings for the component instance from the row's data item.
   * Called once per row when the cell is rendered. Return values are forwarded verbatim
   * to `*ngComponentOutlet`'s `inputs` map (keyed by the @Input() property name).
   */
  cellInputs?: (item: unknown) => Record<string, unknown>;
  /**
   * Card mode (`cardModeBelow`) skips a body line whose `field` has no value. Set this for a `component` column whose
   * component shows data that is not a field of the row (e.g. a status read per row), so its line is always rendered.
   */
  alwaysShowInCards?: boolean;
}

/** Icons of a `booleanIcon` column (AB#5623). */
export interface BooleanIconMapping {
  /** Icon for `true`. Default: a check icon. */
  true?: SVGIcon;
  /** Icon for `false`; `null` = no icon (empty cell). Default: an x icon. */
  false?: SVGIcon | null;
  /** CSS colour of the `true` icon. Default: `var(--mm-list-boolean-true-color, var(--kendo-color-success))`. */
  trueColor?: string;
  /** CSS colour of the `false` icon. Default: `var(--mm-list-boolean-false-color, var(--kendo-color-subtle))`. */
  falseColor?: string;
}

export type ColumnDefinition =
  | string
  | TableColumn;

export type ContextMenuType = 'contextMenu' | 'actionMenu';

/**
 * Callback for applying CSS classes to individual grid rows based on data.
 * Mirrors Kendo Grid's RowClassFn signature.
 *
 * @example
 * ```typescript
 * rowClassFn = (context: { dataItem: any; index: number }) => ({
 *   'row-warning': context.dataItem.status === 'warn',
 *   'row-error': context.dataItem.status === 'error'
 * });
 * ```
 */
export type RowClassFn = (context: { dataItem: unknown; index: number }) => string | string[] | Set<string> | Record<string, boolean>;

/**
 * Translatable messages for the ListViewComponent.
 * Pass translated strings to override the English defaults.
 *
 * Members added after the interface was first published are optional, so an app that builds a
 * complete `ListViewMessages` object for an older library version keeps compiling; a member that
 * is missing (or `undefined`) falls back to {@link DEFAULT_LIST_VIEW_MESSAGES}. New members must
 * be added as optional for the same reason.
 */
export interface ListViewMessages {
  /** Search input placeholder. Default: "Search in all columns..." */
  searchPlaceholder: string;
  /** Tooltip for "Show Row Filter" button. Default: "Show Row Filter" */
  showRowFilter: string;
  /** Tooltip for "Export to Excel" button. Default: "Export to Excel" */
  exportToExcel: string;
  /** Tooltip for "Export to PDF" button. Default: "Export to PDF" */
  exportToPdf: string;
  /** Tooltip for the "Export to CSV" button (AB#8123). Default: "Export to CSV". Optional. */
  exportToCsv?: string;
  /** Tooltip for "Refresh Data" button. Default: "Refresh Data" */
  refreshData: string;
  /** Tooltip for the "Reset Filters" button. Default: "Reset Filters". Optional (added in 3.4). */
  resetFilters?: string;
  /** Tooltip for the collapsed command menu. Default: "Commands". Optional (added in 3.4). */
  commands?: string;
  /** Title for the actions command column. Default: "Actions" */
  actionsColumnTitle: string;
  /** Accessible name of a row's menu button; `{name}` = the row's name. Default: "Actions for {name}" */
  rowActionsFor?: string;
  /** Accessible name of a row's menu button when the row has no name. Default: "Row actions" */
  rowActions?: string;
  /** Disabled reason of a row action whose `CommandItem` has no `disabledReason` (AB#5572). Default: "Not available for this row" */
  rowActionUnavailable?: string;
  /** Disabled reason of every row action while the list loads (AB#5572). Default: "The list is loading" */
  rowActionsLoading?: string;
  /** PDF footer page template. Default: "Page {pageNum} of {totalPages}" */
  pdfPageTemplate: string;
  /** Export progress before the first rows arrived (AB#8122). Default: "Preparing export…". Optional. */
  exportPreparing?: string;
  /** Export progress; `{fetched}` rows loaded of `{total}` (AB#8122). Default: "Exporting {fetched} of {total} rows…". Optional. */
  exportProgress?: string;
  /** Warning when the Excel export hit the row limit; `{limit}`, `{total}` (AB#8122). Default: "Export limited to {limit} of {total} rows.". Optional. */
  exportLimited?: string;
  /** Warning when the PDF export hit its row limit; `{limit}`, `{total}` (AB#8122). Default: "PDF export limited to {limit} of {total} rows. Use the Excel export for all rows.". Optional. */
  pdfExportLimited?: string;
  /** Error when the rows for an export could not be loaded; no file is written (AB#8122). Default: "Export failed: the rows could not be loaded. No file was created.". Optional. */
  exportFailed?: string;

  // Kendo Grid pager messages
  /** Pager: text after page size selector. Default: "items per page" */
  pagerItemsPerPage: string;
  /** Pager: "of" text between page number and total. Default: "of" */
  pagerOf: string;
  /** Pager: text after total count. Default: "items" */
  pagerItems: string;
  /** Pager: text before page input. Default: "Page" */
  pagerPage: string;
  /** Pager: first page button tooltip. Default: "Go to the first page" */
  pagerFirstPage: string;
  /** Pager: last page button tooltip. Default: "Go to the last page" */
  pagerLastPage: string;
  /** Pager: previous page button tooltip. Default: "Go to the previous page" */
  pagerPreviousPage: string;
  /** Pager: next page button tooltip. Default: "Go to the next page" */
  pagerNextPage: string;
  /**
   * Pager: accessible name of the pager, with the placeholders `{currentPage}` and `{totalPages}`.
   * Default: "Page navigation, page {currentPage} of {totalPages}". Optional.
   */
  pagerLabel?: string;
  /** Grid: no records message. Default: "No records available." */
  noRecords: string;
  /** Empty state title while a search or filter matches nothing (`emptyState` set, AB#3444). Default: "No results". Optional. */
  noResultsTitle?: string;
  /** Empty state text while a search or filter matches nothing (AB#3444). Default: "Nothing matches the current search or filter." Optional. */
  noResultsText?: string;
  /** Error state title when the list could not be loaded (AB#8806). Default: "Data could not be loaded". Optional. */
  loadErrorTitle?: string;
  /** Error state text when the list could not be loaded (AB#8806). Default: "The request failed. Try again; if it keeps failing, contact your administrator." Optional. */
  loadErrorText?: string;
  /** Retry button of the error state (AB#8806). Default: "Try again". Optional. */
  loadErrorRetry?: string;
  /** Accessible value of a `booleanIcon` cell that is true (AB#5623). Default: "Yes". Optional. */
  booleanYes?: string;
  /** Accessible value of a `booleanIcon` cell that is false (AB#5623). Default: "No". Optional. */
  booleanNo?: string;
  /** Accessible name of a `booleanIcon` cell; `{column}` = column name, `{value}` = Yes / No (AB#5623). Default: "{column}: {value}". Optional. */
  booleanIconLabel?: string;
  /** Row filter of a `numericRange` column: placeholder of the lower bound (AB#6082). Default: "From". Optional. */
  rangeFrom?: string;
  /** Row filter of a `numericRange` column: placeholder of the upper bound (AB#6082). Default: "To". Optional. */
  rangeTo?: string;
}

/**
 * Texts of the list's shared empty state (`mm-list-view [emptyState]`, AB#3444). `title` / `text`
 * describe a list without records ("No data flows yet"); the `filtered*` texts override the
 * "no results" texts of {@link ListViewMessages} while a search or filter is active.
 */
export interface MmListEmptyState {
  title: string;
  text?: string | null;
  filteredTitle?: string | null;
  filteredText?: string | null;
}

/** Template context of `mm-list-view [emptyTemplate]` (AB#3444). */
export interface MmListEmptyContext {
  /** Same as `filtered`. */
  $implicit: boolean;
  /** A search, row filter or host filter is active (an empty list means "no results"). */
  filtered: boolean;
}

/**
 * One entry of the list toolbar's command group (row filter, exports, reset,
 * refresh). Rendered as a laid-out icon button when the list is wide enough,
 * and as a menu item once the commands collapse.
 */
export interface ListViewCommand {
  id: 'rowFilter' | 'excel' | 'pdf' | 'csv' | 'reset' | 'refresh';
  text: string;
  svgIcon: SVGIcon;
  /** Not available right now, e.g. an export while the list shows the error state of a failed read (AB#8806). */
  disabled?: boolean;
}

/**
 * Default English messages for the ListViewComponent. Complete: every member, including the
 * optional ones, has a value.
 */
export const DEFAULT_LIST_VIEW_MESSAGES: Required<ListViewMessages> = {
  searchPlaceholder: 'Search in all columns...',
  showRowFilter: 'Show Row Filter',
  exportToExcel: 'Export to Excel',
  exportToPdf: 'Export to PDF',
  exportToCsv: 'Export to CSV',
  refreshData: 'Refresh Data',
  resetFilters: 'Reset Filters',
  commands: 'Commands',
  actionsColumnTitle: 'Actions',
  rowActionsFor: 'Actions for {name}',
  rowActions: 'Row actions',
  rowActionUnavailable: 'Not available for this row',
  rowActionsLoading: 'The list is loading',
  pdfPageTemplate: 'Page {pageNum} of {totalPages}',
  exportPreparing: 'Preparing export…',
  exportProgress: 'Exporting {fetched} of {total} rows…',
  exportLimited: 'Export limited to {limit} of {total} rows.',
  pdfExportLimited: 'PDF export limited to {limit} of {total} rows. Use the Excel export for all rows.',
  exportFailed: 'Export failed: the rows could not be loaded. No file was created.',
  pagerItemsPerPage: 'items per page',
  pagerOf: 'of',
  pagerItems: 'items',
  pagerPage: 'Page',
  pagerFirstPage: 'Go to the first page',
  pagerLastPage: 'Go to the last page',
  pagerPreviousPage: 'Go to the previous page',
  pagerNextPage: 'Go to the next page',
  pagerLabel: 'Page navigation, page {currentPage} of {totalPages}',
  noRecords: 'No records available.',
  noResultsTitle: 'No results',
  noResultsText: 'Nothing matches the current search or filter.',
  loadErrorTitle: 'Data could not be loaded',
  loadErrorText: 'The request failed. Try again; if it keeps failing, contact your administrator.',
  loadErrorRetry: 'Try again',
  booleanYes: 'Yes',
  booleanNo: 'No',
  booleanIconLabel: '{column}: {value}',
  rangeFrom: 'From',
  rangeTo: 'To',
};

/**
 * Merges app-supplied list-view messages over {@link DEFAULT_LIST_VIEW_MESSAGES}. Members that
 * are missing, `undefined` or `null` keep their default, so an app compiled against an older
 * `ListViewMessages` shape (or one that leaves a translation unset) never renders an empty label.
 */
export function resolveListViewMessages(
  messages: Partial<ListViewMessages> | null | undefined
): Required<ListViewMessages> {
  const resolved: Required<ListViewMessages> = { ...DEFAULT_LIST_VIEW_MESSAGES };
  if (!messages) {
    return resolved;
  }
  for (const key of Object.keys(messages) as (keyof ListViewMessages)[]) {
    const value = messages[key];
    if (value !== undefined && value !== null) {
      resolved[key] = value;
    }
  }
  return resolved;
}

/** The members of `messages` that are set (not `undefined`, not `null`), so they can be spread over other messages. */
export function withoutUnset(messages: Partial<ListViewMessages> | null | undefined): Partial<ListViewMessages> {
  const result: Partial<ListViewMessages> = {};
  if (!messages) {
    return result;
  }
  for (const key of Object.keys(messages) as (keyof ListViewMessages)[]) {
    const value = messages[key];
    if (value !== undefined && value !== null) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

/**
 * App-wide translations of the `mm-list-view` messages (AB#8806): every list view merges them under its own
 * `[messages]` input, so an app translates e.g. the error state of a failed read once instead of per list.
 * A function is read each time a list view is created, on every `[messages]` change and, when the host provides
 * `MM_LANGUAGE`, again on every language change (a list opened before the switch follows it), so it can return the
 * texts of the current language: `{ provide: MM_LIST_VIEW_MESSAGES, useFactory: () => { const t = inject(TranslateService); return () => ({ loadErrorTitle: t.instant('…') }); } }`.
 * Members that are missing keep the English default.
 */
export const MM_LIST_VIEW_MESSAGES = new InjectionToken<Partial<ListViewMessages> | (() => Partial<ListViewMessages>)>(
  'MM_LIST_VIEW_MESSAGES'
);
