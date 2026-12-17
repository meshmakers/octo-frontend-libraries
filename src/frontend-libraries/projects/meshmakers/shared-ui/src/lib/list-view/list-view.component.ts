import { PopupRef, PopupService } from '@progress/kendo-angular-popup';
import { afterEveryRender, ChangeDetectionStrategy, ChangeDetectorRef, Component, ContentChild, ElementRef, EventEmitter, HostBinding, Input, NgZone, Output, TemplateRef, ViewChild, effect, inject, OnDestroy, AfterViewInit, signal, untracked } from '@angular/core';
import {
  BooleanFilterCellComponent,
  CellClickEvent,
  CellTemplateDirective, CheckboxColumnComponent,
  ColumnComponent, CommandColumnComponent, CustomMessagesComponent,
  DateFilterCellComponent,
  ExcelExportEvent,
  ExcelModule,
  FilterCellTemplateDirective,
  HeaderTemplateDirective,
  GridComponent, GridDataResult,
  GridSpacerComponent,
  NoRecordsTemplateDirective,
  NumericFilterCellComponent,
  PageChangeEvent,
  PagerSettings, PDFComponent, PDFModule, SelectableSettings, SelectionEvent,
  StringFilterCellComponent,
  ToolbarTemplateDirective
} from '@progress/kendo-angular-grid';
import {DropDownListComponent, ItemTemplateDirective, ValueTemplateDirective} from '@progress/kendo-angular-dropdowns';
import {CompositeFilterDescriptor, FilterDescriptor} from '@progress/kendo-data-query';
import {ListViewFiltersDirective} from './list-view-filters.directive';
import {ListViewEmptyActionsDirective} from './list-view-empty-actions.directive';
import {BadgeMapping, ColumnDefinition, ContextMenuType, ListViewCommand, ListViewMessages, MM_LIST_VIEW_MESSAGES, MmListEmptyContext, MmListEmptyState, resolveListViewMessages, RowClassFn, StatusFieldConfig, StatusIconMapping, TableColumn, withoutUnset} from './list-view.model';
import {DatePipe, DecimalPipe, NgComponentOutlet, NgTemplateOutlet} from '@angular/common';
import {PascalCasePipe} from '../pipes/pascal-case.pipe';
import {SeparatorComponent, CheckBoxComponent, NumericTextBoxComponent} from '@progress/kendo-angular-inputs';
import {checkIcon, fileCsvIcon, fileExcelIcon, filePdfIcon, filterIcon, filterClearIcon, moreVerticalIcon, slidersIcon, arrowRotateCwIcon, xIcon} from '@progress/kendo-svg-icons';
import {MmListViewDataBindingDirective} from '../directives/mm-list-view-data-binding.directive';
import {MM_LANGUAGE} from '../i18n/mm-translate';
import {injectMmFormatLocale} from '../i18n/mm-format-locale';
import type {ListLoadError} from '../data-sources/data-source-base';
import {SVGIcon} from '@progress/kendo-svg-icons/dist/svg-icon.interface';
import {ButtonComponent, DropDownButtonComponent, SplitButtonComponent} from '@progress/kendo-angular-buttons';
import {SVGIconModule} from '@progress/kendo-angular-icons';
import {
  ContextMenuComponent, ContextMenuPopupEvent,
  ContextMenuSelectEvent,
  HierarchyBindingDirective,
  MenuItem
} from '@progress/kendo-angular-menu';
import {CommandBaseService, CommandItem, CommandSettingsService, MessageService, MmHttpErrorInterceptor} from '@meshmakers/shared-services';
import {LoaderComponent} from '@progress/kendo-angular-indicators';
import {ActivatedRoute, Router} from '@angular/router';
import {ActionButtonComponent} from '../actions/action-button.component';
import {MM_ROW_ACTIONS_MAX_INLINE, MmAction, isActionDisabled, isActionVisible} from '../actions/action.model';
import {
  MmListRowAction,
  MmListRowActionEvent,
  ResolvedListRowAction,
  resolveListRowAction,
  resolveListRowLabel,
  sameAction,
} from './list-view-row-actions';
import {BytesToSizePipe} from '../pipes/bytes-to-size.pipe';
import {asyncScheduler, Subject, Subscription} from 'rxjs';
import {debounceTime, distinctUntilChanged, observeOn, takeUntil} from 'rxjs/operators';
import {CronHumanizerService} from '../cron-builder/services/cron-humanizer.service';
import {EmptyStateComponent} from '../empty-state/empty-state.component';
import {DEFAULT_EXPORT_PAGE_SIZE, ExportFetchProgress, ExportFetchResult, formatExportMessage} from './list-view-export';
import {buildCsv, CsvColumn, downloadCsv} from './list-view-csv';
import {applyExcelDisplayValues, ExcelColumn} from './list-view-excel';
import {ListViewDateFormatter} from './list-view-date';
import {loadPdfExportFont} from './list-view-pdf-font';

/**
 * Whether the HTTP error interceptor already showed this failure to the user. Data sources pass
 * errors through as they come (an `HttpErrorResponse`, or an Apollo error wrapping it as
 * `networkError` / `cause`), so the wrapped error is checked too.
 */
function reportedByHttpInterceptor(error: unknown): boolean {
  const wrapper = error as { networkError?: unknown; cause?: unknown } | null | undefined;
  return [error, wrapper?.networkError, wrapper?.cause].some(
    (candidate) => candidate !== undefined && candidate !== null && MmHttpErrorInterceptor.reportsToUser(candidate));
}

/** Export formats that fetch all rows of the current query (AB#8122). */
type ListViewExportFormat = 'excel' | 'pdf' | 'csv';

/** Context/overflow menu class of `CommandItem.danger` items (AB#5570); styled globally in the list-view SCSS. */
const DANGER_MENU_ITEM_CLASS = 'mm-list-view-menu-item--danger';

/** Row actions of one row, split for rendering (AB#5572). */
export interface RowActionsView {
  inline: ResolvedListRowAction[];
  menu: ResolvedListRowAction[];
  /** The "…" button is shown (overflowing actions and/or context menu items). */
  hasMenu: boolean;
}

/** Marker on overflow-menu items that came from the row actions (not from `contextMenuCommandItems`). */
interface OverflowRowActionData {
  mmRowAction: true;
  entry: ResolvedListRowAction;
}

function isOverflowRowActionData(data: unknown): data is OverflowRowActionData {
  return !!data && (data as OverflowRowActionData).mmRowAction === true;
}

/** Menu text: `menuLabel` ("Delete…"), plus the disabled reason ("Delete… — The adapter is deployed"). */
function entryMenuText(action: MmAction): string {
  const text = action.menuLabel || action.label;
  return isActionDisabled(action) ? `${text} — ${action.disabledReason!.trim()}` : text;
}

/** Per-instance prefix of the toolbar disabled-reason ids. */
let nextListViewId = 0;

function sameEntries(a: ResolvedListRowAction[], b: ResolvedListRowAction[]): boolean {
  return a.length === b.length && a.every((entry, i) =>
    entry.commandItem === b[i].commandItem && entry.rowAction === b[i].rowAction && sameAction(entry.action, b[i].action));
}

@Component({
  selector: 'mm-list-view',
  imports: [
    GridComponent,
    MmListViewDataBindingDirective,
    ColumnComponent,
    PascalCasePipe,
    ToolbarTemplateDirective,
    GridSpacerComponent,
    ExcelModule,
    PDFModule,
    ButtonComponent,
    DropDownButtonComponent,
    SplitButtonComponent,
    CommandColumnComponent,
    CellTemplateDirective,
    ContextMenuComponent,
    HierarchyBindingDirective,
    CheckboxColumnComponent,
    CheckBoxComponent,
    SeparatorComponent,
    DatePipe,
    DecimalPipe,
    BytesToSizePipe,
    SVGIconModule,
    CustomMessagesComponent,
    FilterCellTemplateDirective,
    HeaderTemplateDirective,
    StringFilterCellComponent,
    NumericFilterCellComponent,
    BooleanFilterCellComponent,
    DateFilterCellComponent,
    DropDownListComponent,
    ValueTemplateDirective,
    ItemTemplateDirective,
    NumericTextBoxComponent,
    NgComponentOutlet,
    NgTemplateOutlet,
    ActionButtonComponent,
    NoRecordsTemplateDirective,
    EmptyStateComponent,
    LoaderComponent
  ],
  templateUrl: './list-view.component.html',
  styleUrl: './list-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListViewComponent extends CommandBaseService implements OnDestroy, AfterViewInit {

  private readonly cronHumanizer = inject(CronHumanizerService);
  private readonly popupService = inject(PopupService);

  protected _columns: TableColumn[] = [];
  private _actionCommandItems: CommandItem[] = [];
  private _contextMenuCommandItems: CommandItem[] = [];
  private searchSubject = new Subject<string | null>();
  private destroy$ = new Subject<void>();
  protected searchValue = '';
  private _selectedRows: unknown[] = [];
  // action menu (button)
  private _actionMenuSelectedRow: unknown | null = null;

  // context menu (right click)
  private _contextMenuSelectedRow: unknown | null = null;

  protected _actionMenuItems: MenuItem[] = [];
  private _rowActions: readonly MmListRowAction[] = [];
  /** Per-row resolved actions; identical results keep their identity (no NG0100, no re-render churn). */
  private rowActionCache = new WeakMap<object, RowActionsView>();
  private readonly activatedRoute = inject(ActivatedRoute, {optional: true});
  private readonly routerForActions = inject(Router, {optional: true});
  protected _contextMenuItems: MenuItem[] = [];
  protected _showRowFilter = false;

  /** Indicates if the data source is currently loading data */
  protected isLoading = signal(false);

  /**
   * Whether the data source reported "not loading" at least once (AB#3444). {@link isLoading}
   * follows the data source one macrotask late (asyncScheduler), so the first render would
   * otherwise show the empty state while the first fetch is already in flight.
   */
  protected readonly loadSettled = signal(false);

  /**
   * The component's own width in pixels, kept current via ResizeObserver.
   * `null` until the first measurement (before that, all columns render visible
   * and auto-sized). Drives `hideBelow` column hiding and `minWidth` pinning.
   */
  protected readonly containerWidth = signal<number | null>(null);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);
  private resizeObserver?: ResizeObserver;

  /** Never auto-page below this many rows, even in a tiny viewport. */
  private static readonly MIN_AUTO_PAGE_SIZE = 5;

  /**
   * Minimum change (in rows) before an already-measured `autoPageSize` is
   * re-applied. Rows can vary in height (component cells such as sparklines,
   * wrapping text) so the derived fit-to-height count jitters by ±1 as the user
   * pages through content. Without this dead-band every page change would
   * re-derive the page size and fire an extra fetch with a realigned `skip`,
   * overlapping the page the user actually navigated to. The very first
   * measurement always applies (it converts the initial default into the fitted
   * size); genuine resizes/density changes move by more than this threshold.
   */
  private static readonly AUTO_PAGE_SIZE_HYSTERESIS = 2;

  /** Measured fit-to-height page size (`autoPageSize`); null until the first measurement. */
  private readonly autoPageSizeValue = signal<number | null>(null);
  /** Last measured row height — reused while a page renders no rows (e.g. empty filter result). */
  private lastMeasuredRowHeight: number | null = null;
  private readonly autoPageSizeRecompute$ = new Subject<void>();

  /**
   * Host-supplied scope/filter controls, rendered in the toolbar rather than in
   * a strip of their own above the grid — see ListViewFiltersDirective.
   */
  @ContentChild(ListViewFiltersDirective) protected filtersTemplate?: ListViewFiltersDirective;

  @ContentChild(ListViewEmptyActionsDirective) protected emptyActionsTemplate?: ListViewEmptyActionsDirective;

  @ViewChild(GridComponent) private gridComponent?: GridComponent;
  @ViewChild(MmListViewDataBindingDirective) private dataBindingDirective?: MmListViewDataBindingDirective;
  @ViewChild(PDFComponent) private pdfComponent?: PDFComponent;
  private readonly messageService = inject(MessageService);
  @ViewChild('gridmenu') public gridContextMenu?: ContextMenuComponent;

  @Output() rowClicked = new EventEmitter<unknown[]>();

  @Input() public pageSize = 20;
  @Input() public skip = 0;

  /**
   * Fit-to-height paging: when enabled, the page size is derived from the grid's
   * available content height and the measured row height, so a page always fills
   * the viewport instead of leaving a half-empty grid with a detached pager on
   * large screens. The pager's page-size dropdown is hidden (a manual choice
   * would be overridden on the next resize). `pageSize` serves as the initial
   * page size until the first measurement; the minimum auto page size is 5.
   */
  @Input() public autoPageSize = false;
  @Input() public rowIsClickable = true;
  @Input() public showRowCheckBoxes = true;
  @Input() public showRowSelectAllCheckBox = true;
  @Input() public contextMenuType: ContextMenuType = 'actionMenu';

  @Input() public leftToolbarActions: CommandItem[] = [];
  @Input() public rightToolbarActions: CommandItem[] = [];

  public get actionCommandItems(): CommandItem[] {
    return this._actionCommandItems;
  }

  @Input() public set actionCommandItems(commandItems: CommandItem[]) {
    console.debug('actionCommandItems setter called', commandItems);
    this._actionCommandItems = commandItems;
    this._actionMenuItems = this.buildMenuItems(commandItems);
    console.debug('_actionMenuItems built', this._actionMenuItems);
  }

  public get contextMenuCommandItems(): CommandItem[] {
    return this._contextMenuCommandItems;
  }

  @Input() public set contextMenuCommandItems(commandItems: CommandItem[]) {
    this._contextMenuCommandItems = commandItems;
    this._contextMenuItems = this.buildMenuItems(commandItems);
  }

  /**
   * Row actions from the shared action model (AB#5572) — preferred over `actionCommandItems`.
   * Rendered after the `actionCommandItems` (which keep working through an adapter); together they
   * get at most {@link maxInlineRowActions} slots, the rest goes into the row's overflow menu.
   */
  @Input() public set rowActions(actions: readonly MmListRowAction[] | null | undefined) {
    this._rowActions = actions ?? [];
    this.rowActionCache = new WeakMap();
  }

  public get rowActions(): readonly MmListRowAction[] {
    return this._rowActions;
  }

  /**
   * Row action slots incl. the overflow ("…") button (guideline §2.2: 3). When the actions do not
   * fit, the last slot opens the overflow menu with the remaining actions and the context menu items.
   */
  @Input() public maxInlineRowActions = MM_ROW_ACTIONS_MAX_INLINE;

  /** An enabled {@link rowActions} action was triggered (inline or from the overflow menu). */
  @Output() public rowAction = new EventEmitter<MmListRowActionEvent>();

  @Input() public excelExportFileName = 'Export.xlsx';
  @Input() public pdfExportFileName = 'Export.pdf';
  /** File name of the CSV export (AB#8123). */
  @Input() public csvExportFileName = 'Export.csv';
  /** Field separator of the CSV export (AB#8123). Default `;`, so the file opens in columns in German Excel. */
  @Input() public csvSeparator = ';';
  /**
   * Locale for numbers and dates in the CSV export (AB#8123). `undefined` (default) = the format
   * locale of the list ({@link formatLocale}: the host's `MM_FORMAT_LOCALE`, else `LOCALE_ID`; `de-AT`:
   * `1234,5`, `31.12.2025 23:45:00`); `null` = locale-neutral (`1234.5`, ISO 8601).
   */
  @Input() public csvLocale: string | null | undefined;
  /**
   * Locale of date and number cells and of the Excel/CSV exports (AB#11195): the host's
   * `MM_FORMAT_LOCALE` (follows a language switch without a reload), else `LOCALE_ID`.
   */
  protected readonly formatLocale = injectMmFormatLocale();
  /** Formatter of `date` cells for the current {@link formatLocale}, created on first use (AB#8630). */
  private dateFormatter: ListViewDateFormatter | null = null;

  /**
   * Rows per request when an export fetches all rows of the current filter, search and sort
   * through the data source (AB#8122). Requests run one after the other, never in parallel.
   * At most the platform's page limit of 1000 (`QUERY_PAGE_LIMIT`, AB#8905); a larger value is cut to it.
   */
  @Input() public exportPageSize = DEFAULT_EXPORT_PAGE_SIZE;

  /**
   * Maximum number of rows an export contains (AB#8122). A larger result is cut to the first
   * `exportRowLimit` rows and the user is told so ("Export limited to N of M rows").
   */
  @Input() public exportRowLimit = 50000;

  /**
   * Maximum number of rows of a PDF export (AB#8122, AB#8630). Kendo renders every exported row
   * into the page and draws the PDF in one synchronous run on the main thread, so the PDF gets a
   * far lower limit than Excel; the effective limit is the smaller of this and
   * {@link exportRowLimit}. The default 1,000 is measured (AB#8630, four columns, Chrome): the
   * longest main-thread block is 4.6 s for 1,000 rows, 14.7 s for 2,000 and 73 s for 5,000.
   */
  @Input() public pdfExportRowLimit = 1000;

  /** Progress of a running export that fetches all rows; `null` while no export runs (AB#8122). */
  protected readonly exportProgress = signal<ExportFetchProgress | null>(null);
  private exportSubscription: Subscription | null = null;
  /** Rows the next Excel export writes; `null` = the rows the grid holds. */
  private excelExportRows: unknown[] | null = null;
  /** Rows Kendo is writing into the Excel workbook right now, for {@link onExcelExport} (AB#9857). */
  private excelWorkbookRows: unknown[] | null = null;
  @Input() public pageable: PagerSettings = {
    buttonCount: 5,
    info: true,
    type: 'numeric',
    pageSizes: [5, 10, 20, 50, 100],
    previousNext: true
  };
  @Input() public sortable = false;
  @Input() public rowFilterEnabled = false;
  @Input() public searchTextBoxEnabled = false;

  /**
   * Persist the user's sort/row-filter/page across visits (localStorage) so they
   * are not re-applied every time. On by default. Set `false` to opt a list out
   * (e.g. a transient/embedded list where a remembered filter would confuse).
   */
  @Input() public persistListState = true;

  /**
   * Storage key for {@link persistListState}. Defaults to the current route path
   * (without query string), which is stable per list page. Set an explicit key
   * when two lists share a route, or to keep the stored state stable across a
   * route rename.
   */
  @Input() public listStateKey?: string;

  private readonly routerRef = inject(Router);

  /**
   * Resolves the effective storage key for this list, or `null` when
   * persistence is disabled. Used by {@link MmListViewDataBindingDirective}.
   */
  public resolveListStateKey(): string | null {
    if (!this.persistListState) {
      return null;
    }
    if (this.listStateKey) {
      return this.listStateKey;
    }
    const path = (this.routerRef.url ?? '').split('?')[0].split('#')[0];
    return path || null;
  }

  /** The page size the grid actually uses: the measured fit-to-height value in `autoPageSize` mode, `pageSize` otherwise. */
  protected effectivePageSize(): number {
    return (this.autoPageSize ? this.autoPageSizeValue() : null) ?? this.pageSize;
  }

  private _cachedAutoPageable?: { source: PagerSettings; result: PagerSettings };

  /** Pager settings the grid uses; in `autoPageSize` mode the page-size dropdown is stripped. Cached per source object to keep the input reference stable across change detection. */
  protected get effectivePageable(): PagerSettings {
    if (!this.autoPageSize) {
      return this.pageable;
    }
    if (this._cachedAutoPageable?.source !== this.pageable) {
      this._cachedAutoPageable = {
        source: this.pageable,
        result: {...this.pageable, pageSizes: false}
      };
    }
    return this._cachedAutoPageable.result;
  }

  /** Whether users can resize columns by dragging the header edges. */
  @Input() public resizable = true;

  /**
   * Width in pixels of the trailing actions command column. The default fits the
   * historical five-button layouts; lists with only an edit button plus the
   * context-menu trigger should pass something around 100.
   */
  @Input() public actionsColumnWidth = 220;

  /**
   * Floor for the actions column HEADER. The header is a translated word, and
   * at the grid's header font "Actions" needs 73px once the cell's padding is
   * counted, German "Aktionen" 83px, Spanish "Acciones" 82px.
   */
  private static readonly MIN_ACTIONS_HEADER_WIDTH = 90;

  /** Measured geometry of one flat icon button in a command cell. */
  private static readonly ACTION_BUTTON_WIDTH = 36;
  private static readonly ACTION_BUTTON_GAP = 6;
  private static readonly COMMAND_CELL_PADDING = 21;

  /**
   * Buttons the actions cell can render at once: one per non-separator action
   * item, plus the context-menu button when that menu is shown inline. Item
   * visibility is evaluated per row, so this is the worst case — which is the
   * case the column has to be wide enough for.
   */
  private get maxActionButtons(): number {
    const candidates = this._actionMenuItems.filter(item => !item.separator).length +
      this._rowActions.filter(a => !a.overflow).length;
    const forcedMenu = this.hasContextMenuButton || this._rowActions.some(a => a.overflow);
    const slots = Math.max(1, Math.floor(this.maxInlineRowActions));
    if (!forcedMenu && candidates <= slots) {
      return candidates;
    }
    return Math.min(candidates, slots - 1) + 1;
  }

  /** The context menu is opened from the row's "…" button (not by right click). */
  private get hasContextMenuButton(): boolean {
    return this._contextMenuCommandItems.length > 0 && this.contextMenuType === 'actionMenu';
  }

  /** The list renders an actions column / card actions at all. */
  protected get hasRowActions(): boolean {
    return this._actionMenuItems.length > 0 || this._rowActions.length > 0 || this.hasContextMenuButton;
  }

  /**
   * The actions column width actually used.
   *
   * A host sizes this by eye and gets it wrong in both directions: too narrow
   * for the header (three Studio lists passed 70 and rendered "ACTIO…") or too
   * narrow for the buttons (the same 70, and even a 90 that fits the header,
   * clipped the third button off an archives row). Both floors are computed
   * rather than guessed, so the column always fits its own content.
   */
  protected get effectiveActionsColumnWidth(): number {
    const buttons = this.maxActionButtons;
    const contentWidth = buttons === 0
      ? 0
      : ListViewComponent.COMMAND_CELL_PADDING +
        buttons * ListViewComponent.ACTION_BUTTON_WIDTH +
        (buttons - 1) * ListViewComponent.ACTION_BUTTON_GAP;

    return Math.max(
      this.actionsColumnWidth,
      ListViewComponent.MIN_ACTIONS_HEADER_WIDTH,
      contentWidth,
    );
  }

  /**
   * Hides the row-checkbox column while the list view is narrower than this many
   * pixels — on phone-sized layouts multi-select via checkboxes is impractical and
   * the 40px are better spent on the data columns. Pass `null` to always show them.
   */
  @Input() public hideCheckboxesBelow: number | null = 600;

  /**
   * Compact-toolbar breakpoint: below this component width the host gets the
   * `mm-list-view-narrow` class, which wraps the grid toolbar and stretches the
   * search input to a full row instead of stacking every control vertically.
   */
  @HostBinding('class.mm-list-view-narrow')
  protected get isNarrow(): boolean {
    const width = this.containerWidth();
    return width !== null && width < 600;
  }

  /**
   * Card mode (AB#4930): below this component width the rows render as
   * stacked cards instead of a horizontally scrolling table — the first
   * column becomes the card title, every other column a labeled line
   * (empty values are skipped, `hideBelow` is ignored because cards have
   * vertical room), and the actions-column buttons move into the card
   * header. Sorting headers and the row filter are unavailable while cards
   * are active; the toolbar search and quick-view bars keep working.
   * `null` (the default) keeps the table at every width.
   */
  @Input() public cardModeBelow: number | null = null;

  /**
   * Below this component width the toolbar's command buttons (row filter,
   * exports, reset, refresh) collapse into a single overflow menu. Above it
   * they stay laid out, because reaching a command in one click beats hiding
   * it behind a menu whenever there is room.
   *
   * Measured against the component's OWN width, not the viewport: expanding or
   * collapsing the app drawer changes the space a list has by ~240px without
   * the window ever resizing.
   */
  @Input() public collapseCommandsBelow = 900;

  /**
   * Tells the list that the host holds filters of its own (quick-view bars,
   * app-side field filters) that a reset would clear. The toolbar's reset
   * button only shows while something is filtered, and the list cannot see
   * those host filters by itself.
   */
  @Input() public hasExternalFilters = false;

  /**
   * Empty state of the list (AB#3444): when set, a list without records shows the shared
   * `mm-empty-state` — one OctoBot `idle` with {@link MmListEmptyState.title} / `text` — instead
   * of the plain "No records available." line; while a search, row filter or host filter
   * ({@link hasExternalFilters}) is active it shows OctoBot `look` with the "no results" texts.
   * Nothing is shown while the list loads (including before the first fetch answered). The figure appears once per list, never in rows.
   */
  @Input() public emptyState: MmListEmptyState | null = null;

  /**
   * Fully custom empty state (wins over {@link emptyState}). Context: `$implicit` / `filtered`
   * is `true` while a search or filter is active.
   */
  @Input() public emptyTemplate: TemplateRef<MmListEmptyContext> | null = null;

  /**
   * Whether a search, row filter or host filter narrows the rows right now (sorting does not),
   * i.e. an empty list means "no results" rather than "no records yet".
   */
  protected get isFiltered(): boolean {
    if (this.hasExternalFilters || this.searchValue.trim().length > 0) {
      return true;
    }
    return (this.dataBindingDirective?.currentState?.filter?.filters?.length ?? 0) > 0;
  }

  protected keepEmptyActionKeysFromGrid(event: KeyboardEvent): void {
    const keyForThePage = event.key === 'Escape';
    if (!keyForThePage) {
      event.stopPropagation();
    }
  }

  /** Why the last read failed (AB#8806); while set, the list shows its error state instead of rows, empty state and pager. */
  protected get loadError(): ListLoadError | null {
    return this.dataBindingDirective?.loadError ?? null;
  }

  /** The server reason in one readable line (AB#8806): "CODE: message", only the code, or only the message. */
  protected loadErrorDetail(error: ListLoadError): string | null {
    const parts = [error.code, error.message].filter((part): part is string => !!part && part.trim().length > 0);
    return parts.length > 0 ? parts.join(': ') : null;
  }

  /** "Try again" of the error state (AB#8806): one new fetch with the current filter, sort, page and search. */
  protected retryLoad(): void {
    this.dataBindingDirective?.retryLoad();
  }

  protected get emptyContext(): MmListEmptyContext {
    const filtered = this.isFiltered;
    return { $implicit: filtered, filtered };
  }

  /**
   * Whether anything narrows or reorders the default view right now: a row
   * filter, a column sort, free-text search, or host-side filters announced
   * through {@link hasExternalFilters}. Paging is deliberately not counted —
   * the pager already gets back to page 1.
   */
  protected get hasActiveFilters(): boolean {
    if (this.hasExternalFilters || this.searchValue.trim().length > 0) {
      return true;
    }
    const state = this.dataBindingDirective?.currentState;
    if (!state) {
      return false;
    }
    const hasRowFilter = (state.filter?.filters?.length ?? 0) > 0;
    const hasSort = (state.sort ?? []).some(descriptor => !!descriptor.dir);
    return hasRowFilter || hasSort;
  }

  /** True while the command buttons are collapsed into the overflow menu. */
  protected get commandsCollapsed(): boolean {
    const width = this.containerWidth();
    return width !== null && width < this.collapseCommandsBelow;
  }

  /**
   * The commands available right now, in toolbar order. The row filter is
   * omitted in card mode: cards have no column headers for a filter row to
   * appear in, and the grid already drops `filterable` there — leaving the
   * button visible offered to toggle something that cannot exist. Reset shows
   * only while something is actually filtered, sorted or searched (see
   * {@link hasActiveFilters}); on the default view there is nothing to reset,
   * so the button would only be noise. It is independent of card mode, so a
   * filter set before the switch can still be cleared.
   */
  protected get toolbarCommands(): ListViewCommand[] {
    const commands: ListViewCommand[] = [];
    if (this.rowFilterEnabled && !this.isCardMode) {
      commands.push({ id: 'rowFilter', text: this._messages.showRowFilter, svgIcon: this.filterIcon });
    }
    // No export while the read failed (AB#8806): the grid holds no rows, the file would be empty.
    const noExport = !!this.loadError;
    commands.push(
      { id: 'excel', text: this._messages.exportToExcel, svgIcon: this.excelSVG, disabled: noExport },
      { id: 'pdf', text: this._messages.exportToPdf, svgIcon: this.pdfSVG, disabled: noExport },
      { id: 'csv', text: this._messages.exportToCsv, svgIcon: this.csvSVG, disabled: noExport },
    );
    if (this.hasActiveFilters) {
      commands.push({ id: 'reset', text: this._messages.resetFilters, svgIcon: this.resetFilterIcon });
    }
    commands.push({ id: 'refresh', text: this._messages.refreshData, svgIcon: this.refreshIcon });
    return commands;
  }

  /**
   * Runs a command by id, from a laid-out toolbar button or from the collapsed
   * command menu. Excel and PDF go through {@link runExport}, which fetches all
   * rows of the current query first (AB#8122).
   */
  protected onCommand(id: string): void {
    switch (id) {
      case 'rowFilter': this.onShowRowFilter(); break;
      case 'excel': this.runExport('excel'); break;
      case 'pdf': this.runExport('pdf'); break;
      case 'csv': this.runExport('csv'); break;
      case 'reset': this.onReset(); break;
      case 'refresh': this.onRefresh(); break;
    }
  }

  /** Whether an export is fetching rows right now (export commands are disabled meanwhile). */
  protected get isExporting(): boolean {
    return this.exportProgress() !== null;
  }

  /** Text of the export progress indicator, e.g. "Exporting 4000 of 35000 rows…". */
  protected get exportProgressText(): string {
    const progress = this.exportProgress();
    if (!progress) {
      return '';
    }
    if (progress.target === null) {
      return this._messages.exportPreparing;
    }
    return formatExportMessage(this._messages.exportProgress, {fetched: progress.fetched, total: progress.target});
  }

  /**
   * Exports to Excel, PDF or CSV with all rows of the current filter, search and sort (AB#8122, AB#8123).
   *
   * When the grid already holds every row (client-side data, or a single page) the export
   * writes those rows as before. Otherwise the rows are fetched through the data binding —
   * sequential pages of {@link exportPageSize}, at most {@link exportRowLimit} rows
   * ({@link pdfExportRowLimit} for PDF) — while the list stays usable. A cut result is reported
   * with a warning; a failed fetch with an error notification and no file. The grid's page,
   * sort, filter and the persisted list state are not changed.
   */
  protected runExport(format: ListViewExportFormat): void {
    const grid = this.gridComponent;
    if (!grid || this.isExporting || this.loadError) {
      return;
    }
    const directive = this.dataBindingDirective;
    if (!directive || this.gridRows().length >= this.gridTotal()) {
      this.writeExport(format, null);
      return;
    }
    const limit = format === 'pdf' ? Math.min(this.pdfExportRowLimit, this.exportRowLimit) : this.exportRowLimit;
    this.exportProgress.set({fetched: 0, target: null, totalCount: null});
    this.exportSubscription = directive.fetchAllRowsForExport(this.exportPageSize, limit, (progress) => {
      this.exportProgress.set(progress);
    }).subscribe({
      next: (result) => {
        this.exportSubscription = null;
        this.exportProgress.set(null);
        if (result.limited) {
          const template = format === 'pdf' ? this._messages.pdfExportLimited : this._messages.exportLimited;
          this.messageService.showWarning(formatExportMessage(template, {limit: result.rows.length, total: result.totalCount}));
        }
        this.writeExport(format, result);
      },
      error: (error: unknown) => {
        this.exportSubscription = null;
        this.exportProgress.set(null);
        console.error('[mm-list-view] export fetch failed:', error);
        // The HTTP error interceptor may already have told the user (status 0, 400, 403, 409);
        // a second toast for the same failure would only repeat it. No file is written either way.
        if (!reportedByHttpInterceptor(error)) {
          this.messageService.showError(this._messages.exportFailed);
        }
      }
    });
  }

  /**
   * Data callback of `<kendo-grid-excel [fetchData]>`: the rows fetched by {@link runExport},
   * or the rows the grid holds. Kendo calls it synchronously from `saveAsExcel()`.
   */
  protected get excelExportData(): () => { data: unknown[] } {
    return () => {
      const rows = this.excelExportRows ?? this.gridRows();
      this.excelExportRows = null;
      this.excelWorkbookRows = rows;
      return {data: rows};
    };
  }

  /**
   * `(excelExport)` of the grid (AB#9857): Kendo built the workbook from the rows of
   * {@link excelExportData} (synchronously, before it saves the file). Writes the list's display
   * values into it, mirroring the CSV export (AB#8836): formatter text as shown, `numeric` columns
   * with `format` as numbers with the matching Excel number format, raw `date` / `iso8601` values
   * as Excel dates.
   */
  protected onExcelExport(event: ExcelExportEvent): void {
    const rows = this.excelWorkbookRows;
    this.excelWorkbookRows = null;
    if (!rows) {
      return;
    }
    const columns: ExcelColumn[] = this._columns.map((column) => ({
      formatted: !!column.formatter,
      isDate: !column.formatter && (column.dataType === 'date' || column.dataType === 'iso8601'),
      dateFormat: column.format || undefined,
      // An iso8601 cell goes through `| date:column.format`, whose default (mediumDate) shows no time.
      dateOnlyByDefault: column.dataType === 'iso8601',
      numberFormat: !column.formatter && column.dataType === 'numeric' && column.format ? column.format : undefined,
      value: (row: unknown) => {
        const element = row as Record<string, unknown>;
        return column.formatter ? this.getFormattedValue(element, column) : this.getValue(element, column);
      }
    }));
    applyExcelDisplayValues(event.workbook, rows, columns, this.formatLocale());
  }

  private writeExport(format: ListViewExportFormat, result: ExportFetchResult | null): void {
    const grid = this.gridComponent;
    if (!grid) {
      return;
    }
    if (format === 'excel') {
      this.excelExportRows = result ? result.rows : null;
      grid.saveAsExcel();
      return;
    }
    if (format === 'csv') {
      this.writeCsv(result ? result.rows : this.gridRows());
      return;
    }
    this.writePdf(result);
  }

  /**
   * Writes the PDF (AB#8630): first loads the embedded font (once, on demand) so umlauts and ß
   * print, then runs Kendo's export. The export commands stay disabled while the font loads.
   */
  private writePdf(result: ExportFetchResult | null): void {
    this.exportProgress.set({fetched: 0, target: null, totalCount: null});
    void loadPdfExportFont().then(() => {
      this.exportProgress.set(null);
      this.savePdf(result);
    });
  }

  private savePdf(result: ExportFetchResult | null): void {
    const grid = this.gridComponent;
    if (!grid) {
      return;
    }
    const pdf = this.pdfComponent;
    const directive = this.dataBindingDirective;
    // Kendo renders all pages only while the page size is below the grid total; otherwise the
    // rows on screen are all there is and the grid is drawn as it is.
    if (!result || !pdf || !directive || (grid.pageSize ?? Number.POSITIVE_INFINITY) >= this.gridTotal()) {
      grid.saveAsPDF();
      return;
    }
    directive.preparePdfExport(result.rows);
    pdf.allPages = true;
    try {
      grid.saveAsPDF();
    } finally {
      // Kendo reads allPages synchronously when the export starts.
      pdf.allPages = false;
      directive.cancelPdfExport();
    }
  }

  /**
   * Writes the CSV file (AB#8123): header row with the column titles as in the Excel export, one
   * line per row; a column `formatter` wins over the raw value, as in the list.
   *
   * AB#8836: text a `formatter` wrote is exported as it is shown, never parsed as a date again;
   * only raw `date` / `iso8601` values are dates. A `numeric` column without a formatter is
   * written with its display format (`column.format`, e.g. `1.2-2`), as the list shows it.
   */
  private writeCsv(rows: unknown[]): void {
    const columns: CsvColumn[] = this._columns.map((column) => ({
      title: this.csvColumnTitle(column),
      isDate: !column.formatter && (column.dataType === 'date' || column.dataType === 'iso8601'),
      numberFormat: !column.formatter && column.dataType === 'numeric' && column.format ? column.format : undefined,
      value: (row: unknown) => {
        const element = row as Record<string, unknown>;
        return column.formatter ? this.getFormattedValue(element, column) : this.getValue(element, column);
      }
    }));
    const locale = this.csvLocale === undefined ? this.formatLocale() : this.csvLocale;
    downloadCsv(buildCsv(rows, columns, {separator: this.csvSeparator, locale}), this.csvExportFileName);
  }

  /** Header text of a column, same as the Excel export (display name, first letter upper case). */
  private csvColumnTitle(column: TableColumn): string {
    const name = this.getDisplayName(column) ?? '';
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
  }

  /** Rows the grid holds right now (the current page with server paging). */
  private gridRows(): unknown[] {
    const data = this.gridComponent?.data as { data?: unknown[] } | unknown[] | null | undefined;
    if (Array.isArray(data)) {
      return data;
    }
    return Array.isArray(data?.data) ? data.data : [];
  }

  /** Total rows of the current query as the grid knows it. */
  private gridTotal(): number {
    const data = this.gridComponent?.data as { total?: number } | unknown[] | null | undefined;
    if (Array.isArray(data)) {
      return data.length;
    }
    return typeof data?.total === 'number' ? data.total : this.gridRows().length;
  }

  @HostBinding('class.mm-list-view-cards')
  protected get isCardMode(): boolean {
    const width = this.containerWidth();
    return this.cardModeBelow !== null && width !== null && width < this.cardModeBelow;
  }

  /** First column = the card's title/identity line (AB#4930). */
  protected get cardTitleColumn(): TableColumn | null {
    return this._columns.length > 0 ? this._columns[0] : null;
  }

  /** Every column after the title one — the card's labeled body lines. */
  protected get cardBodyColumns(): TableColumn[] {
    return this._columns.slice(1);
  }

  /**
   * Empty values render no body line, so cards stay tight (AB#4930). A column with `alwaysShowInCards` always gets its
   * line: its component renders data that is not a field of the row (AB#8985: "Last backup" of the Child tenants list).
   */
  protected hasCardValue(element: Record<string, unknown>, column: TableColumn): boolean {
    if (column.alwaysShowInCards) {
      return true;
    }
    if (column.dataType === 'statusIcons') {
      return this.getStatusFields(column).some(
        (fieldConfig) => !!this.getStatusIconMapping(element, fieldConfig)
      );
    }
    if (column.formatter) {
      return !!this.getFormattedValue(element, column);
    }
    const value = this.getValue(element, column);
    return value !== null && value !== undefined && value !== '';
  }

  /**
   * Callback for applying CSS classes to grid rows based on row data.
   * Passed through to Kendo Grid's [rowClass] input.
   */
  @Input() public rowClass: RowClassFn | undefined;

  protected readonly defaultRowClass: RowClassFn = () => ({});

  /**
   * App-wide translations of the list messages (AB#8806), read when the list is created, on every `messages`
   * change and - for a function - again whenever the host's {@link MM_LANGUAGE} changes.
   */
  private readonly appMessages = inject(MM_LIST_VIEW_MESSAGES, { optional: true });
  private readonly appLanguage = inject(MM_LANGUAGE, { optional: true });
  private readonly messagesCdr = inject(ChangeDetectorRef);
  /** The list's own `[messages]`, kept so a language change can merge them over the new app-wide texts. */
  private _ownMessages: Partial<ListViewMessages> = {};

  protected _messages: Required<ListViewMessages> = resolveListViewMessages(this.readAppMessages());

  /**
   * Translated messages. Partial: members that are not supplied (or are `undefined`) keep the
   * app-wide translation of {@link MM_LIST_VIEW_MESSAGES}, else the English default from
   * `DEFAULT_LIST_VIEW_MESSAGES`.
   */
  @Input() public set messages(value: Partial<ListViewMessages> | null | undefined) {
    this._ownMessages = withoutUnset(value);
    this._messages = resolveListViewMessages({ ...this.readAppMessages(), ...this._ownMessages });
    // New texts re-render the visible cells (Yes / No, labels), also when set from code (AB#6156).
    this.messagesCdr.markForCheck();
  }

  public get messages(): Required<ListViewMessages> {
    return this._messages;
  }

  private readAppMessages(): Partial<ListViewMessages> | null {
    const messages = this.appMessages;
    return typeof messages === 'function' ? messages() : messages;
  }

  @Input() public selectable: SelectableSettings = {
    enabled: false
  };

  @Input() public set columns(cols: ColumnDefinition[]) {
    if (cols === null || cols === undefined || cols.length === 0) {
      this._columns = [];
      return;
    }

    this._columns = [];

    for (const column of cols) {
      if (typeof column === 'string') {
        this._columns.push({field: column, dataType: 'text'});
      } else {
        this._columns.push(column);
      }
    }
  }

  public get columns(): TableColumn[] {
    return this._columns;
  }

  constructor() {
    const commandSettingsService = inject(CommandSettingsService);
    const router = inject(Router);

    super(commandSettingsService, router);

    // A list created before the host switched its language (e.g. on a direct page load, before the
    // language setting is read) follows the switch (AB#8806). Every language change also re-renders the
    // visible cells, so texts a column formatter, a badge or status mapping or the Yes / No messages derive
    // in the current language relabel without a refetch (AB#6156).
    const language = this.appLanguage;
    if (language) {
      effect(() => {
        language();
        untracked(() => {
          if (typeof this.appMessages === 'function') {
            this._messages = resolveListViewMessages({ ...this.readAppMessages(), ...this._ownMessages });
          }
          this.messagesCdr.markForCheck();
        });
      });
    }

    // Setup debounce for search
    this.searchSubject.pipe(
      debounceTime(500), // Wait 500 ms after last input
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe((value) => {
      this.onExecuteFilter.emit(value);
    });

    // Debounced fit-to-height recomputation (resize bursts, load-completions)
    this.autoPageSizeRecompute$.pipe(
      debounceTime(150),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.recomputeAutoPageSize();
    });

    // Kendo writes the pager's aria-label only when the pager is created and when total/skip/pageSize change,
    // never when the messages change, so a language switch would keep the old name (AB#6082).
    afterEveryRender(() => this.applyPagerLabel());
  }

  /** The pager's accessible name for the grid's current page, from `messages.pagerLabel`. */
  pagerLabelText(): string {
    const grid = this.gridComponent;
    const pageSize = grid?.pageSize || 0;
    const data = grid?.data as GridDataResult | unknown[] | null | undefined;
    const total = Array.isArray(data) ? data.length : (data?.total ?? 0);
    const currentPage = pageSize > 0 ? Math.floor((grid?.skip || 0) / pageSize) + 1 : 1;
    const totalPages = pageSize > 0 ? Math.ceil(total / pageSize) : 0;
    return this._messages.pagerLabel
      .replace('{currentPage}', String(currentPage))
      .replace('{totalPages}', String(totalPages));
  }

  private applyPagerLabel(): void {
    const host = this.hostElement.nativeElement as HTMLElement;
    // Only this list's own grid: a list nested in a detail row writes its own pager.
    const grid = host.querySelector('kendo-grid');
    if (!grid) return;
    const pagers = grid.querySelectorAll(':scope > kendo-pager');
    if (pagers.length === 0) return;
    const label = this.pagerLabelText();
    pagers.forEach(pager => {
      if (pager.getAttribute('aria-label') !== label) {
        pager.setAttribute('aria-label', label);
      }
    });
  }

  ngAfterViewInit(): void {
    // Subscribe to loading state from the data binding directive.
    // Use asyncScheduler to defer each emission to a separate macrotask,
    // preventing the signal from changing during Angular's CD verify pass
    // (which causes NG0100 when Apollo returns cached data quickly).
    if (this.dataBindingDirective) {
      this.dataBindingDirective.isLoading$.pipe(
        observeOn(asyncScheduler),
        takeUntil(this.destroy$)
      ).subscribe(loading => {
        this.isLoading.set(loading);
        if (!loading) {
          this.loadSettled.set(true);
        }
        // Measure the fit-to-height page size only ONCE, when data first
        // renders (initial default → fitted). After that, page-size changes come
        // solely from the ResizeObserver (genuine viewport/density changes).
        // Re-measuring after every load would let per-page row-height
        // differences (wrapping descriptions, sparklines) re-derive the page
        // size mid-navigation, firing a second fetch that realigns `skip` and
        // overlaps the page the user just opened.
        if (!loading && this.autoPageSize && this.autoPageSizeValue() === null) {
          this.autoPageSizeRecompute$.next();
        }
      });
    }

    // Track the component's own width for hideBelow/minWidth column behavior.
    // The callback fires outside the Angular zone; re-enter it so the signal
    // update schedules change detection for this OnPush component.
    if (typeof ResizeObserver !== 'undefined') {
      const hostNative = this.hostElement.nativeElement;
      this.resizeObserver = new ResizeObserver(entries => {
        let hostWidth: number | undefined;
        let resized = false;
        for (const entry of entries) {
          resized = true;
          if (entry.target === hostNative) {
            hostWidth = entry.contentRect.width;
          }
        }
        this.ngZone.run(() => {
          if (hostWidth !== undefined) {
            this.containerWidth.set(hostWidth);
          }
          if (resized && this.autoPageSize) {
            this.autoPageSizeRecompute$.next();
          }
        });
      });
      this.resizeObserver.observe(hostNative);

      // The grid content viewport shrinks/grows independently of the host
      // (toolbar wrap, filter row toggle) — observe it too in auto mode.
      if (this.autoPageSize) {
        const content = hostNative.querySelector('.k-grid-content');
        if (content) {
          this.resizeObserver.observe(content);
        }
      }
    }
  }

  /**
   * Measures the grid's content viewport and the rendered row height, derives the
   * number of rows that fit and applies it as the new page size (grid + query state)
   * when it differs from the current one. No-op until a row has been rendered at
   * least once (there is nothing to measure on a fully empty grid).
   */
  private recomputeAutoPageSize(): void {
    if (!this.autoPageSize) {
      return;
    }
    const content = this.hostElement.nativeElement.querySelector('.k-grid-content');
    if (!content) {
      return;
    }
    // Measure the TALLEST rendered row, not just the first one. Rows in a list
    // can vary greatly in height (component cells such as sparklines / last-run,
    // wrapping descriptions), and the first row's height differs from page to
    // page. Measuring only the first row made the derived page size swing
    // between pages; keying off the tallest row keeps it stable and guarantees
    // a full page never overflows into a scrollbar.
    let measuredRowHeight = 0;
    content.querySelectorAll('tbody tr').forEach((row: HTMLElement) => {
      const height = row.getBoundingClientRect().height;
      if (height > measuredRowHeight) {
        measuredRowHeight = height;
      }
    });
    const rowHeight = measuredRowHeight || this.lastMeasuredRowHeight;
    if (!rowHeight || content.clientHeight <= 0) {
      return;
    }
    this.lastMeasuredRowHeight = rowHeight;
    const take = Math.max(ListViewComponent.MIN_AUTO_PAGE_SIZE, Math.floor(content.clientHeight / rowHeight));
    const current = this.effectivePageSize();
    if (take === current) {
      return;
    }
    // After the first measurement, ignore small (±1) changes: they come from
    // per-page row-height jitter, and applying them would fire an extra fetch
    // that realigns `skip` and overlaps the page the user just opened. Genuine
    // resizes/density changes exceed the hysteresis band and still apply.
    if (this.autoPageSizeValue() !== null &&
        Math.abs(take - current) < ListViewComponent.AUTO_PAGE_SIZE_HYSTERESIS) {
      return;
    }
    this.autoPageSizeValue.set(take);
    this.dataBindingDirective?.applyPageSize(take);
  }

  ngOnDestroy(): void {
    this.closeToolbarHint();
    this.resizeObserver?.disconnect();
    this.exportSubscription?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * CSS class carrying the column's `align` to its header and body cells
   * (`mm-col-align-right` …); empty for the default start alignment so the
   * grid's own cell classes stay untouched.
   */
  protected alignClass(column: TableColumn): string {
    return column.align ? `mm-col-align-${column.align}` : '';
  }

  /**
   * Below this column width the date and numeric row-filter cells render
   * compact (see `isCompactFilter`). Kendo's date filter cell is a date picker
   * plus an operator picker: in a 120px column the calendar toggle (33px) and
   * the operator (34px) leave the date input 35px — three characters of a
   * dd.MM.yyyy. The threshold is the width at which the full cell fits.
   */
  private static readonly COMPACT_FILTER_BELOW = 180;

  /**
   * Whether the column's row-filter cell drops its secondary controls — the
   * calendar toggle of a date filter (Alt+Down still opens the calendar, the
   * masked input stays), the spinners of a numeric filter — and tightens its
   * padding, because the column is narrower than `COMPACT_FILTER_BELOW`.
   * Auto-sized columns without a width are never compact.
   */
  protected isCompactFilter(column: TableColumn): boolean {
    const width = this.getEffectiveWidth(column);
    return width !== undefined && width < ListViewComponent.COMPACT_FILTER_BELOW;
  }

  /** Whether the column is hidden at the current component width (`hideBelow`). */
  protected isColumnHidden(column: TableColumn): boolean {
    const width = this.containerWidth();
    return width !== null && column.hideBelow !== undefined && width < column.hideBelow;
  }

  /** Whether the row-checkbox column is rendered (selection enabled AND above `hideCheckboxesBelow`). */
  protected showCheckboxColumn(): boolean {
    if (!this.showRowCheckBoxes || !this.selectable.enabled) {
      return false;
    }
    if (this.isCardMode) {
      // Cards keep their checkbox: the compact layout leaves room for it and
      // the selection-dependent toolbar actions stay usable on phones.
      return true;
    }
    const width = this.containerWidth();
    return this.hideCheckboxesBelow === null || width === null || width >= this.hideCheckboxesBelow;
  }

  /**
   * Resolves the width passed to the Kendo column. Fixed-width columns keep their
   * configured width. Auto columns normally stay auto (undefined) so they stretch into
   * the remaining space — but once the space left over per auto column drops below the
   * column's `minWidth`, the column is pinned to `minWidth`. The grid's total width then
   * exceeds the container and Kendo shows a horizontal scrollbar instead of silently
   * collapsing the auto columns to zero.
   */
  protected getEffectiveWidth(column: TableColumn): number | undefined {
    if (column.width !== undefined) {
      return column.width;
    }
    if (column.minWidth === undefined) {
      return undefined;
    }
    const containerWidth = this.containerWidth();
    if (containerWidth === null) {
      return undefined;
    }

    const visibleColumns = this._columns.filter(c => !this.isColumnHidden(c));
    let fixedWidth = visibleColumns.reduce((sum, c) => sum + (c.width ?? 0), 0);
    if (this.showCheckboxColumn()) {
      fixedWidth += this.checkboxColumnWidth;
    }
    if (this.hasRowActions) {
      fixedWidth += this.effectiveActionsColumnWidth;
    }

    const autoColumns = visibleColumns.filter(c => c.width === undefined);
    const widthPerAutoColumn = (containerWidth - fixedWidth) / Math.max(autoColumns.length, 1);
    return widthPerAutoColumn < column.minWidth ? column.minWidth : undefined;
  }

  // Wide enough for the largest density tier: at an 18px root font the cell
  // carries 13.5px padding per side plus an 18px checkbox (= 45px). At 40px
  // the cell overflowed and Kendo's ellipsis rendered a stray "…" next to
  // every checkbox on xlarge density.
  protected readonly checkboxColumnWidth = 48;

  /** Compact checkbox gutter in card mode — the card sits right next to it (AB#4930). */
  protected get effectiveCheckboxColumnWidth(): number {
    return this.isCardMode ? 32 : this.checkboxColumnWidth;
  }

  protected getDisplayName(column: TableColumn): string {
    return column.displayName ?? column.field;
  }

  protected getIsDisabled(commandItem: CommandItem, dataItem?: unknown): boolean {
    return CommandBaseService.getIsDisabled(commandItem, dataItem);
  }

  /**
   * Toolbar variant of {@link getIsDisabled}: an `isDisabled` callback receives
   * the current checkbox selection (always an array of row items, possibly
   * empty), so selection-dependent toolbar actions can disable themselves
   * until rows are selected — instead of answering an empty-selection click
   * with a hint message.
   */
  protected getToolbarItemDisabled(commandItem: CommandItem): boolean {
    return CommandBaseService.getIsDisabled(commandItem, this._selectedRows);
  }

  /**
   * Toolbar emphasis (AB#6211, action guideline §9): host toolbar actions are flat and neutral;
   * only an item flagged `primary` renders as the solid primary button. The page's one primary
   * action belongs in the page header, so the flag is for lists without one.
   */
  protected toolbarItemThemeColor(commandItem: CommandItem): 'primary' | 'base' {
    return commandItem.primary ? 'primary' : 'base';
  }

  /** Fill mode of a host toolbar action: the item's own `fillMode`, else solid for `primary`, flat otherwise. */
  protected toolbarItemFillMode(commandItem: CommandItem): NonNullable<CommandItem['fillMode']> {
    return commandItem.fillMode ?? (commandItem.primary ? 'solid' : 'flat');
  }

  /**
   * Why a disabled toolbar action cannot run (AB#6211, guideline §2.5), or `null`. Only for items
   * with a `disabledReason` (a callback receives the current selection); such a button stays
   * focusable (`aria-disabled`) and announces the reason. Without a reason the button is plainly
   * `disabled` as before.
   */
  protected toolbarItemDisabledReason(commandItem: CommandItem): string | null {
    if (!commandItem.disabledReason || !this.getToolbarItemDisabled(commandItem)) {
      return null;
    }
    const reason = typeof commandItem.disabledReason === 'function'
      ? commandItem.disabledReason(this._selectedRows)
      : commandItem.disabledReason;
    return reason?.trim() ? reason.trim() : null;
  }

  private readonly toolbarReasonPrefix = `mm-list-view-toolbar-reason-${nextListViewId++}`;

  /**
   * Id of the element carrying a toolbar action's disabled reason: unique per list instance,
   * toolbar band and position (ids of host items may repeat between the bands).
   */
  protected toolbarReasonId(side: 'left' | 'right', index: number): string {
    return `${this.toolbarReasonPrefix}-${side}-${index}`;
  }

  /** Tooltip of a host toolbar action: `tooltip` or `text`, plus " — reason" while disabled with a reason. */
  protected toolbarItemTitle(commandItem: CommandItem, reason: string | null): string {
    const label = commandItem.tooltip ?? commandItem.text ?? '';
    return reason ? `${label} — ${reason}` : label;
  }

  @ViewChild('toolbarHint', {static: true}) private toolbarHintTemplate?: TemplateRef<unknown>;
  /** Text of the open focus hint (read by the hint template). */
  protected readonly toolbarHintText = signal('');
  private toolbarHintRef: PopupRef | null = null;
  private toolbarPointerFocus = false;

  /** A pointer press precedes the focus: no hint (keyboard focus only, like :focus-visible). */
  protected onToolbarPointerDown(): void {
    this.toolbarPointerFocus = true;
  }

  /**
   * Keyboard focus on a toolbar action disabled with a reason (AB#6211, guideline §2.5): shows the
   * reason as a hint below the control. Rendered through the PopupService under the application
   * root (not inside the grid, whose toolbar clips overflow); closed on blur and Escape.
   */
  protected onToolbarFocusIn(event: FocusEvent, reason: string | null): void {
    const pointer = this.toolbarPointerFocus;
    this.toolbarPointerFocus = false;
    this.closeToolbarHint();
    const anchor = event.target as HTMLElement | null;
    if (!reason || pointer || !anchor || !this.toolbarHintTemplate) {
      return;
    }
    this.toolbarHintText.set(reason);
    this.toolbarHintRef = this.popupService.open({
      anchor,
      content: this.toolbarHintTemplate,
      anchorAlign: {horizontal: 'left', vertical: 'bottom'},
      popupAlign: {horizontal: 'left', vertical: 'top'},
      margin: {horizontal: 0, vertical: 4},
      popupClass: 'mm-list-view-toolbar-hint-popup',
      animate: false,
    });
  }

  /** Closes the focus hint (blur, Escape, destroy). */
  protected closeToolbarHint(): void {
    this.toolbarHintRef?.close();
    this.toolbarHintRef = null;
  }

  /**
   * Accessible name of a host toolbar action. A button with a visible text is named by that
   * text; an icon-only one (no text) gets its tooltip as `aria-label`, because `title` alone is
   * not reliably announced (action guideline §2.2: icon-only = tooltip + aria-label).
   */
  protected toolbarItemAriaLabel(commandItem: CommandItem): string | null {
    if (commandItem.text?.trim()) {
      return null;
    }
    return commandItem.tooltip?.trim() ? commandItem.tooltip : null;
  }

  private readonly buttonAttributesCache = new Map<string, Record<string, string>>();
  private static readonly NO_BUTTON_ATTRIBUTES: Record<string, string> = {};

  /**
   * `buttonAttributes` for Kendo split / dropdown buttons: the accessible name (same rule as
   * {@link toolbarItemAriaLabel}) and, while disabled with a reason, `aria-disabled` +
   * `aria-describedby`. Cached per combination so change detection sees a stable object.
   */
  protected toolbarItemButtonAttributes(commandItem: CommandItem, reasonId: string | null = null): Record<string, string> {
    const label = this.toolbarItemAriaLabel(commandItem);
    if (!reasonId) {
      return label ? this.ariaLabelAttributes(label) : ListViewComponent.NO_BUTTON_ATTRIBUTES;
    }
    const key = `${label ?? ''}\u0000${reasonId}`;
    let attributes = this.buttonAttributesCache.get(key);
    if (!attributes) {
      attributes = { ...(label ? { 'aria-label': label } : {}), 'aria-disabled': 'true', 'aria-describedby': reasonId };
      this.buttonAttributesCache.set(key, attributes);
    }
    return attributes;
  }

  /** `buttonAttributes` of the icon-only menu the commands collapse into. */
  protected get commandsMenuButtonAttributes(): Record<string, string> {
    return this.ariaLabelAttributes(this._messages.commands);
  }

  private ariaLabelAttributes(label: string): Record<string, string> {
    let attributes = this.buttonAttributesCache.get(label);
    if (!attributes) {
      attributes = { 'aria-label': label };
      this.buttonAttributesCache.set(label, attributes);
    }
    return attributes;
  }

  protected getValue(element: Record<string, unknown>, column: TableColumn): unknown {
    if(column.field.indexOf('.') === -1) {
      return element[column.field];
    }

    // First check if the field exists as a flat key (e.g., "contact.firstName" stored directly)
    if (element[column.field] !== undefined) {
      return element[column.field];
    }

    // Otherwise try nested object traversal (e.g., element.contact.firstName)
    const keys = column.field.split('.');
    let value: unknown = element;
    for(const key of keys) {
      if (value === null || value === undefined) {
        return undefined;
      }
      value = (value as Record<string, unknown>)[key];
    }
    return value;
  }

  /**
   * Produces the formatted cell content when a column defines a `formatter` callback.
   * Returns `null` when no formatter is configured so the template can fall back to
   * the dataType-driven rendering.
   */
  protected getFormattedValue(element: Record<string, unknown>, column: TableColumn): string | null {
    if (!column.formatter) return null;
    const value = this.getValue(element, column);
    return column.formatter(value, element);
  }

  /**
   * Text of a `date` cell (AB#8630): one line, in the {@link formatLocale} (AB#11195), `column.format` as an
   * Angular date format when set — never the raw `Date.toString()`. See {@link ListViewDateFormatter}.
   */
  protected getDateText(element: Record<string, unknown>, column: TableColumn): string {
    const locale = this.formatLocale();
    if (this.dateFormatter?.locale !== locale) {
      this.dateFormatter = new ListViewDateFormatter(locale);
    }
    return this.dateFormatter.format(this.getValue(element, column), column.format);
  }

  /**
   * Cell text of the PDF export (AB#8630): the column `formatter` wins; `date` and `iso8601`
   * columns print formatted dates in one line; every other value prints as text.
   */
  protected getPdfCellText(element: Record<string, unknown>, column: TableColumn): string {
    if (column.formatter) {
      return this.getFormattedValue(element, column) ?? '';
    }
    if (column.dataType === 'date' || column.dataType === 'iso8601') {
      return this.getDateText(element, column);
    }
    const value = this.getValue(element, column);
    return value === null || value === undefined ? '' : String(value);
  }

  /**
   * The `title` attribute of a grid cell or card-mode line (AB#6168): the column's `cellTitle` when it
   * returns a non-empty string, else (grid cells only, `withTruncate`) the full text of a `truncate`
   * column, else none (`null`). Evaluated on every render, so it follows a language switch like the cell text.
   */
  protected resolveCellTitle(element: Record<string, unknown>, column: TableColumn, withTruncate = true): string | null {
    if (column.cellTitle) {
      const title = column.cellTitle(element);
      if (typeof title === 'string' && title !== '') {
        return title;
      }
    }
    return withTruncate && column.truncate ? this.getCellTitle(element, column) : null;
  }

  /**
   * Plain-text representation of the cell value used as the `title` attribute on truncated
   * cells so the full string is reachable via the browser's native tooltip on hover.
   * Honours `formatter` first, then falls back to a stringified raw value.
   */
  protected getCellTitle(element: Record<string, unknown>, column: TableColumn): string | null {
    const formatted = this.getFormattedValue(element, column);
    if (formatted !== null && formatted !== undefined) {
      return formatted;
    }
    if (column.dataType === 'date') {
      return this.getDateText(element, column) || null;
    }
    const value = this.getValue(element, column);
    if (value === null || value === undefined) return null;
    return String(value);
  }

  protected getFilterType(column: TableColumn): 'text' | 'numeric' | 'boolean' | 'date' {
    switch (column.dataType) {
      case 'text':
      case 'numeric':
      case 'boolean':
      case 'date':
        return column.dataType;
      case 'booleanIcon':
        return 'boolean';
      case 'numericRange':
      case 'progressBar':
        return 'numeric';
      case 'iso8601':
        return 'date';
      default:
        return 'text';
    }
  }

  /**
   * State of a `booleanIcon` cell (AB#5623): `'true'` / `'false'` for booleans (also the strings
   * "true" / "false"), `null` for an empty or non-boolean value (empty cell).
   */
  protected booleanIconState(element: Record<string, unknown>, column: TableColumn): 'true' | 'false' | null {
    const value = this.getValue(element, column);
    if (value === true || value === 'true') return 'true';
    if (value === false || value === 'false') return 'false';
    return null;
  }

  /** Icon of a `booleanIcon` cell: the column's `booleanIcons`, else check / x; `null` = no icon. */
  protected booleanIcon(column: TableColumn, state: 'true' | 'false'): SVGIcon | null {
    const icons = column.booleanIcons;
    if (state === 'true') {
      return icons?.true ?? checkIcon;
    }
    return icons?.false === null ? null : icons?.false ?? xIcon;
  }

  /** Accessible name of a `booleanIcon` cell: "<column>: Yes|No" from the messages (AB#5623). */
  protected booleanIconLabel(column: TableColumn, state: 'true' | 'false'): string {
    const value = state === 'true' ? this._messages.booleanYes : this._messages.booleanNo;
    const name = this.getDisplayName(column) ?? '';
    return name ? this._messages.booleanIconLabel.replace('{column}', name).replace('{value}', value) : value;
  }

  /** Input attributes of a read-only boolean cell, cached per column and name (AB#5621). */
  private readonly booleanCellAttributeCache = new WeakMap<TableColumn, { name: string; attributes: Record<string, string> }>();

  /**
   * Input attributes of a `boolean` cell's read-only checkbox: its accessible name is the column's
   * display name (AB#5621), so a screen reader announces "<column>, checked" instead of an unnamed
   * checkbox.
   */
  protected booleanCellAttributes(column: TableColumn): Record<string, string> {
    const name = this.getDisplayName(column) ?? '';
    const cached = this.booleanCellAttributeCache.get(column);
    if (cached && cached.name === name) {
      return cached.attributes;
    }
    const attributes: Record<string, string> = name ? { 'aria-label': name } : {};
    this.booleanCellAttributeCache.set(column, { name, attributes });
    return attributes;
  }

  /**
   * Gets all status field configurations for a statusIcons column.
   * Returns an array of StatusFieldConfig, whether the column uses single or multi-field configuration.
   */
  protected getStatusFields(column: TableColumn): StatusFieldConfig[] {
    if (column.statusFields && column.statusFields.length > 0) {
      return column.statusFields;
    } else if (column.statusMapping) {
      return [{field: column.field, statusMapping: column.statusMapping}];
    } else {
      return [];
    }
  }

  /**
   * Gets the status icon mapping for a specific field value in a data item.
   */
  protected getStatusIconMapping(dataItem: Record<string, unknown>, fieldConfig: StatusFieldConfig): StatusIconMapping | null {
    const value = this.getFieldValue(dataItem, fieldConfig.field);
    if (value === null || value === undefined) {
      return null;
    }
    return fieldConfig.statusMapping[String(value)] ?? null;
  }

  /**
   * Resolves the badge appearance for a cell from the column's `badgeMapping`. Returns null when
   * no mapping is configured or no entry matches the cell's value — the template falls back to a
   * neutral default badge in that case so missing-mapping entries don't blank out the column.
   */
  protected getBadgeMapping(dataItem: Record<string, unknown>, column: TableColumn): BadgeMapping | null {
    if (!column.badgeMapping) {
      return null;
    }
    const value = this.getFieldValue(dataItem, column.field);
    if (value === null || value === undefined) {
      return null;
    }
    return column.badgeMapping[String(value)] ?? null;
  }

  /**
   * Helper to get a field value from a data item, supporting nested fields.
   */
  private getFieldValue(element: Record<string, unknown>, field: string): unknown {
    if (field.indexOf('.') === -1) {
      return element[field];
    }
    const keys = field.split('.');
    let value: unknown = element;
    for (const key of keys) {
      if (value === null || value === undefined) {
        return null;
      }
      value = (value as Record<string, unknown>)[key];
    }
    return value;
  }

  /**
   * Resolves the @Input bindings for a `dataType: 'component'` cell.
   * Returns an empty object when no `cellInputs` factory is configured so
   * `*ngComponentOutlet` still renders the component (with its default state).
   */
  protected getCellInputs(dataItem: Record<string, unknown>, column: TableColumn): Record<string, unknown> {
    return column.cellInputs ? column.cellInputs(dataItem) : {};
  }

  /**
   * Gets the human-readable description of a cron expression.
   */
  protected getCronHumanReadable(expression: unknown): string {
    if (!expression || typeof expression !== 'string') return '';
    return this.cronHumanizer.toHumanReadable(expression, 'en');
  }

  protected hasFilterOptions(column: TableColumn): boolean {
    return !!column.filterOptions && column.filterOptions.length > 0;
  }

  protected getSelectedFilterValue(column: TableColumn): string | null {
    const grid = this.gridComponent;
    if (!grid) return null;
    const filter = grid.filter as CompositeFilterDescriptor;
    if (!filter?.filters) return null;
    const fd = filter.filters.find(
      f => 'field' in f && (f as FilterDescriptor).field === column.field
    ) as FilterDescriptor | undefined;
    return fd?.value as string | null ?? null;
  }

  protected onDropdownFilter(value: string | null, column: TableColumn): void {
    const grid = this.gridComponent;
    if (!grid) return;

    const currentFilter: CompositeFilterDescriptor = grid.filter as CompositeFilterDescriptor ?? { logic: 'and', filters: [] };
    // Remove existing filter for this field
    const otherFilters = currentFilter.filters.filter(
      f => !('field' in f) || (f as FilterDescriptor).field !== column.field
    );

    if (value) {
      otherFilters.push({ field: column.field, operator: 'eq', value });
    }

    const newFilter: CompositeFilterDescriptor = { logic: 'and', filters: otherFilters };
    grid.filter = newFilter;
    // Sync filter into directive state and trigger rebind
    this.dataBindingDirective?.notifyFilterChange(newFilter);
  }

  protected getRangeFilterValue(column: TableColumn, operator: 'gte' | 'lte'): number | null {
    const grid = this.gridComponent;
    if (!grid?.filter) return null;
    const currentFilter = grid.filter as CompositeFilterDescriptor;
    const fd = currentFilter.filters.find(
      f => 'field' in f && (f as FilterDescriptor).field === column.field &&
           (f as FilterDescriptor).operator === operator
    ) as FilterDescriptor | undefined;
    return fd?.value as number | null ?? null;
  }

  protected onRangeFilterChange(value: number | null, column: TableColumn, operator: 'gte' | 'lte'): void {
    const grid = this.gridComponent;
    if (!grid) return;

    const currentFilter: CompositeFilterDescriptor = grid.filter as CompositeFilterDescriptor ?? { logic: 'and', filters: [] };
    // Remove existing filter for this field + operator
    const otherFilters = currentFilter.filters.filter(
      f => !('field' in f) || (f as FilterDescriptor).field !== column.field ||
           (f as FilterDescriptor).operator !== operator
    );

    if (value !== null && value !== undefined) {
      otherFilters.push({ field: column.field, operator, value });
    }

    const newFilter: CompositeFilterDescriptor = { logic: 'and', filters: otherFilters };
    grid.filter = newFilter;
    this.dataBindingDirective?.notifyFilterChange(newFilter);
  }

  protected onShowRowFilter() {
    if (this.rowFilterEnabled) {
      this._showRowFilter = !this._showRowFilter;
    }
  }

  protected onRefresh() {
    this.onRefreshData.emit();
  }

  /**
   * Resets all filtering back to the default view: clears the row filter,
   * column sort, free-text search and page offset, drops the persisted state,
   * and emits {@link onResetFilters} so the host can also reset its own
   * quick-view/bar filters.
   */
  protected onReset(): void {
    this.dataBindingDirective?.resetState();
    this.restoreSearchValue(null);
    this.resetFilters.emit();
  }

  public onExecuteFilter = new EventEmitter<string | null>();
  public onRefreshData = new EventEmitter<void>();
  /** Emitted when the toolbar "Reset Filters" button is clicked (host resets its bar filters). */
  @Output() public resetFilters = new EventEmitter<void>();

  protected async onFilter(value: string | null): Promise<void> {
    this.searchValue = value || '';
    this.searchSubject.next(value);
  }

  /**
   * Restores the search box's displayed text without re-triggering a fetch
   * (used by {@link MmListViewDataBindingDirective} when replaying a persisted
   * list state — the directive already carries the value into the initial fetch).
   */
  public restoreSearchValue(value: string | null): void {
    this.searchValue = value || '';
  }

  protected readonly filterIcon = filterIcon;
  protected readonly pdfSVG: SVGIcon = filePdfIcon;
  protected readonly excelSVG: SVGIcon = fileExcelIcon;
  protected readonly csvSVG: SVGIcon = fileCsvIcon;
  protected readonly refreshIcon = arrowRotateCwIcon;
  protected readonly resetFilterIcon = filterClearIcon;

  protected onRowSelect(event: SelectionEvent) {
    // _selectedRows is an array of selected rows
    // here all dataItems of the selected Rows are pushed into _selectedRows
    this._selectedRows.push(...event.selectedRows?.map(r => r.dataItem) ?? []);
    // remove event.deselectedRows from _selectedRows
    this._selectedRows = this._selectedRows.filter(r => !event.deselectedRows?.map(r => r.dataItem)?.includes(r));

    if (this.rowIsClickable) {
      this.rowClicked.emit(this._selectedRows);  // Emit the clicked row data
    }
  }

  protected onPageChange(_event: PageChangeEvent) {
    this._selectedRows = [];
  }

  /**
   * Forgets the checkbox selection. Kendo resets its own (index-based) row selection whenever the grid gets
   * new data, without emitting `selectionChange`; the data binding calls this at the same moment, so
   * selection-dependent toolbar actions do not stay enabled for rows that are no longer ticked, or no longer
   * exist after a delete (AB#8428).
   */
  public clearSelection(): void {
    this._selectedRows = [];
  }

  protected async onContextMenuSelect(_event: ContextMenuSelectEvent): Promise<void> {

    const data = _event.item?.data?.data as CommandItem | OverflowRowActionData | undefined;
    if (!data) {
      return;
    }
    if (isOverflowRowActionData(data)) {
      const row = this._actionMenuSelectedRow;
      if (data.entry.commandItem) {
        await this.navigateAsync(data.entry.commandItem, row);
      } else {
        await this.triggerRowAction(data.entry, row);
      }
      return;
    }
    const commandItem = data;

    if (this._actionMenuSelectedRow) {
      await this.navigateAsync(commandItem, this._actionMenuSelectedRow);
    } else if (this._selectedRows.length > 0) {
      if (this._selectedRows.length === 1) {
        await this.navigateAsync(commandItem, this._selectedRows[0]);
      } else {
        await this.navigateAsync(commandItem, this._selectedRows);
      }
    } else if (this._contextMenuSelectedRow) {
      await this.navigateAsync(commandItem, this._contextMenuSelectedRow);
    }
  }

  protected onCellClick(e: CellClickEvent): void {
    if (e.type === 'contextmenu' && this.contextMenuType === 'contextMenu') {
      const originalEvent = e.originalEvent;
      originalEvent.preventDefault();

      this._contextMenuSelectedRow = e.dataItem;

      this.gridContextMenu?.show({
        left: this.clampContextMenuX(originalEvent.pageX),
        top: originalEvent.pageY,
      });
    }
  }

  /**
   * On narrow (phone) viewports the context-menu popup opened at the pointer
   * can overflow the right edge — Kendo's collision fit checks against a
   * layout viewport the overflowing popup itself just widened, so it never
   * kicks in. Clamp the anchor so a typically-sized menu stays on screen;
   * wide viewports keep Kendo's own positioning untouched (AB#4930).
   */
  private clampContextMenuX(x: number): number {
    const viewportWidth = document.documentElement.clientWidth;
    if (viewportWidth >= 768) {
      return x;
    }
    const estimatedMenuWidth = Math.min(288, viewportWidth - 16);
    return Math.max(8, Math.min(x, viewportWidth - estimatedMenuWidth));
  }

  protected async onSelectOptionActionItem(event: Event, dataItem: unknown, menuItem: MenuItem): Promise<void> {
    // Stop propagation to prevent grid from handling the click (e.g., for selection)
    event.stopPropagation();
    event.preventDefault();

    console.debug('onSelectOptionActionItem', { dataItem, menuItem });

    const commandItem = menuItem.data as CommandItem;
    if (!commandItem) {
      console.warn('onSelectOptionActionItem: No commandItem found in menuItem.data');
      return;
    }

    await this.navigateAsync(commandItem, dataItem);
  }

  /**
   * Row field naming a row for assistive technology (row menu "Actions for <name>", action
   * buttons "<action> <name>"). Falls back to `rtWellKnownName`, then `rtId`. A dotted path
   * (`contact.displayName`) reads a nested value (AB#5623).
   */
  @Input() public rowLabelField = 'name';

  /** Human name of a row (`rowLabelField`, `rtWellKnownName`, `rtId`), or '' when unknown. */
  protected rowLabel(dataItem: unknown): string {
    return resolveListRowLabel(dataItem, this.rowLabelField);
  }

  /** Accessible name and tooltip of the row menu button. */
  protected rowActionsLabel(dataItem: unknown): string {
    const name = this.rowLabel(dataItem);
    return name ? this.messages.rowActionsFor.replace('{name}', name) : this.messages.rowActions;
  }

  protected getMenuItemVisible(menuItem: MenuItem, dataItem: unknown): boolean {
    const commandItem = menuItem.data as CommandItem;
    if (commandItem) {
      return CommandBaseService.getIsVisibleSync(commandItem, dataItem);
    }
    return true;
  }

  protected getMenuItemDisabled(menuItem: MenuItem, dataItem: unknown): boolean {
    const commandItem = menuItem.data as CommandItem;
    if (commandItem) {
      return CommandBaseService.getIsDisabled(commandItem, dataItem);
    }
    return menuItem.disabled ?? false;
  }

  protected onContextMenu(dataItem: unknown, e: PointerEvent) {
    this._actionMenuSelectedRow = dataItem;
    // Rebuild context menu items with updated disabled state for the current row.
    // A new array reference is needed so Kendo's kendoMenuHierarchyBinding detects the change.
    const overflow = this.rowActionsView(dataItem).menu.map((entry): MenuItem => ({
      text: entryMenuText(entry.action),
      svgIcon: entry.action.icon as SVGIcon,
      data: {mmRowAction: true, entry} satisfies OverflowRowActionData,
      disabled: isActionDisabled(entry.action),
      cssClass: entry.action.danger ? DANGER_MENU_ITEM_CLASS : undefined,
    }));
    const contextItems = this.contextMenuType === 'actionMenu'
      ? this.buildContextMenuItemsWithDisabledState(this._contextMenuCommandItems, dataItem)
      : [];
    this._contextMenuItems = overflow.length && contextItems.length
      ? [...overflow, {separator: true}, ...contextItems]
      : [...overflow, ...contextItems];
    if (this._contextMenuItems.length === 0) {
      // Every item is hidden for this row (`isVisible`): no empty popup. No popup means no close event, so clear the
      // selected row here, or a later selection would act on this row.
      this._contextMenuItems = this.buildMenuItems(this._contextMenuCommandItems);
      this._actionMenuSelectedRow = null;
      return;
    }
    this.gridContextMenu?.show({
      left: this.clampContextMenuX(e.pageX),
      top: e.pageY,
    });
  }

  /**
   * Row menu items of one row: `isDisabled` per row, and items whose `isVisible` is false for the row are left out
   * (AB#8985 — a row menu offers "Show backup progress" instead of "Backup" while a backup runs). An asynchronous
   * `isVisible` counts as visible (`CommandBaseService.getIsVisibleSync`). Separators that would lead, trail or
   * repeat after hidden items are dropped.
   */
  private buildContextMenuItemsWithDisabledState(commandItems: CommandItem[], dataItem: unknown): MenuItem[] {
    const items: MenuItem[] = [];
    for (const commandItem of commandItems) {
      if (commandItem.type === 'separator') {
        if (items.length > 0 && !items[items.length - 1].separator) {
          items.push({ separator: true });
        }
      } else if (!CommandBaseService.getIsVisibleSync(commandItem, dataItem)) {
        continue;
      } else {
        let childMenuItems: MenuItem[] | undefined;
        if (commandItem.children) {
          childMenuItems = this.buildContextMenuItemsWithDisabledState(commandItem.children, dataItem);
        }
        items.push({
          text: commandItem.text,
          svgIcon: commandItem.svgIcon as SVGIcon,
          data: commandItem,
          items: childMenuItems,
          disabled: CommandBaseService.getIsDisabled(commandItem, dataItem),
          cssClass: commandItem.danger ? DANGER_MENU_ITEM_CLASS : undefined,
        });
      }
    }
    while (items.length > 0 && items[items.length - 1].separator) {
      items.pop();
    }
    return items;
  }

  protected onContextMenuClosed(_event: ContextMenuPopupEvent) {
    this._contextMenuSelectedRow = null;
    this._actionMenuSelectedRow = null;
    // Back to the static items: `hasContextMenuButton` and the column width rely on them.
    this._contextMenuItems = this.buildMenuItems(this._contextMenuCommandItems);
  }

  /**
   * Row actions of one row (AB#5572): `actionCommandItems` (adapter) followed by `rowActions`,
   * split into inline buttons and overflow-menu entries (max {@link maxInlineRowActions} slots,
   * context menu items and `overflow: true` actions force the "…" button).
   */
  protected rowActionsView(dataItem: unknown): RowActionsView {
    const loadingReason = this.isLoading() ? this._messages.rowActionsLoading : null;
    const resolved: ResolvedListRowAction[] = [];
    for (const commandItem of this._actionCommandItems) {
      if (commandItem.type === 'separator' || !CommandBaseService.getIsVisibleSync(commandItem, dataItem)) {
        continue;
      }
      resolved.push({commandItem, action: this.commandItemAction(commandItem, dataItem, loadingReason)});
    }
    for (const rowAction of this._rowActions) {
      const action = resolveListRowAction(rowAction, dataItem);
      if (!isActionVisible(action)) {
        continue;
      }
      resolved.push({rowAction, action: loadingReason && !isActionDisabled(action) ? {...action, disabledReason: loadingReason} : action});
    }

    const candidates = resolved.filter(e => !e.action.overflow);
    const forced = resolved.filter(e => e.action.overflow);
    const slots = Math.max(1, Math.floor(this.maxInlineRowActions));
    const needsMenu = forced.length > 0 || candidates.length > slots || this.hasContextMenuButton;
    const inlineCount = needsMenu ? Math.max(0, slots - 1) : candidates.length;
    const view: RowActionsView = {
      inline: candidates.slice(0, inlineCount),
      menu: [...candidates.slice(inlineCount), ...forced],
      hasMenu: needsMenu,
    };
    return this.stableView(dataItem, view);
  }

  /** Accessible name of the row action group: "Actions for <row>". */
  protected rowActionsGroupLabel(dataItem: unknown): string {
    return this.rowActionsLabel(dataItem);
  }

  protected async onInlineRowAction(entry: ResolvedListRowAction, dataItem: unknown): Promise<void> {
    if (entry.commandItem) {
      // A routerLink-rendered action navigated already; CommandItems never use MmAction.link.
      await this.navigateAsync(entry.commandItem, dataItem);
      return;
    }
    // Inline link actions navigate via their own routerLink.
    await this.triggerRowAction(entry, dataItem, !!entry.action.link);
  }

  private async triggerRowAction(entry: ResolvedListRowAction, row: unknown, navigated = false): Promise<void> {
    const action = entry.action;
    if (isActionDisabled(action)) {
      return;
    }
    if (!navigated && action.link && this.routerForActions) {
      const commands = typeof action.link.commands === 'string' ? [action.link.commands] : [...action.link.commands];
      void this.routerForActions.navigate(commands, {queryParams: action.link.queryParams, relativeTo: this.activatedRoute ?? undefined});
    }
    this.rowAction.emit({id: action.id, action, row});
    await entry.rowAction?.run?.(row);
  }

  /** `CommandItem` → `MmAction` adapter (AB#5572): `isDisabled` → reason, `danger`, icon, text. */
  private commandItemAction(commandItem: CommandItem, dataItem: unknown, loadingReason: string | null): MmAction {
    let disabledReason: string | null = null;
    if (CommandBaseService.getIsDisabled(commandItem, dataItem)) {
      const reason = typeof commandItem.disabledReason === 'function'
        ? commandItem.disabledReason(dataItem)
        : commandItem.disabledReason;
      disabledReason = reason && reason.trim() ? reason : this._messages.rowActionUnavailable;
    }
    return {
      id: commandItem.id,
      label: commandItem.text || commandItem.tooltip || commandItem.id,
      icon: commandItem.svgIcon as SVGIcon | undefined,
      danger: !!commandItem.danger,
      disabledReason: disabledReason ?? loadingReason,
    };
  }

  private stableView(dataItem: unknown, view: RowActionsView): RowActionsView {
    if (typeof dataItem !== 'object' || dataItem === null) {
      return view;
    }
    const previous = this.rowActionCache.get(dataItem);
    if (previous && sameEntries(previous.inline, view.inline) && sameEntries(previous.menu, view.menu)
      && previous.hasMenu === view.hasMenu) {
      return previous;
    }
    this.rowActionCache.set(dataItem, view);
    return view;
  }


  protected async onToolbarCommand(commandItem: CommandItem): Promise<void> {
    if (this._selectedRows.length === 1) {
      await this.navigateAsync(commandItem, this._selectedRows[0]);
    } else {
      await this.navigateAsync(commandItem, this._selectedRows);
    }
  }

  protected async onToolbarDropdownItemClick(childItem: CommandItem): Promise<void> {
    if (this._selectedRows.length === 1) {
      await this.navigateAsync(childItem, this._selectedRows[0]);
    } else {
      await this.navigateAsync(childItem, this._selectedRows);
    }
  }

  private buildMenuItems(commandItems: CommandItem[]): MenuItem[] {

    const items = new Array<MenuItem>();

    for (const commandItem of commandItems) {

      if (commandItem.type === 'separator') {
        items.push({separator: true});
      } else {

        let childMenuItems: MenuItem[] | undefined = undefined;
        if (commandItem.children) {
          childMenuItems = this.buildMenuItems(commandItem.children)
        }

        items.push({
          text: commandItem.text,
          svgIcon: commandItem.svgIcon,
          data: commandItem,
          items: childMenuItems,
          cssClass: commandItem.danger ? DANGER_MENU_ITEM_CLASS : undefined,
        });
      }
    }

    return items;
  }

  protected getPdfPageText(pageNum: number, totalPages: number): string {
    return this._messages.pdfPageTemplate
      .replace('{pageNum}', String(pageNum))
      .replace('{totalPages}', String(totalPages));
  }

  protected readonly moreVerticalIcon = moreVerticalIcon;
  /**
   * Sliders, not an ellipsis. Host toolbars conventionally use the vertical
   * ellipsis for their own overflow group, and two "more" menus side by side
   * say nothing about which holds what. These commands are the table's options
   * — filter, exports, refresh — so the icon says "options" and the two menus
   * are told apart by meaning rather than by dot orientation.
   */
  protected readonly commandsIcon = slidersIcon;


}
