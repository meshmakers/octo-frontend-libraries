# @meshmakers/shared-ui - CLAUDE.md

## Build Commands

```bash
# From frontend-libraries root
npm run build:shared-ui

# Lint
npm run lint:shared-ui

# Run tests
npm run test:shared-ui
```

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, CLAUDE.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests

## Architecture Overview

### Components

| Component | Selector | Key Pattern |
|-----------|----------|-------------|
| `ListViewComponent` | `mm-list-view` | Data-source directive binding, Kendo Grid |
| `BaseFormComponent` | `mm-base-form` | Form wrapper, auto unsaved changes detection |
| `BaseTreeDetailComponent` | — | Base class for tree + detail layouts |
| `TreeComponent` | `mm-tree` | Kendo TreeView with drag-drop |
| `CronBuilderComponent` | `mm-cron-builder` | ControlValueAccessor, reactive forms; every button is `type="button"`, so it never submits the form it sits in; `config` is a signal input (a new object, e.g. another `locale`, re-describes the schedule at once); `config.scheduleTypes` limits the tabs offered (all when omitted); a stored value opens on a tab only when that tab generates the same schedule (`CronParserService.isEquivalent`, Quartz `?`, `0/N`, day names), otherwise on Custom (also a value it cannot read, e.g. five fields), and its text is kept until the user edits, also when the host writes a new value after an edit (README) |
| `TimeRangePickerComponent` | `mm-time-range-picker` | Multiple modes, Date + ISO outputs |
| `CopyableTextComponent` | `mm-copyable-text` | Clipboard API |
| `EntitySelectInputComponent` | `mm-entity-select-input` | Autocomplete with dialog fallback |
| `RowActionsComponent` | `mm-row-actions` | Row actions from `MmAction[]`: icon buttons, max 3 slots + overflow, focusable disabled reasons (AB#5570, `docs/actions.md`) |
| `ActionButtonComponent` | `mm-action-button` | One `MmAction` as icon / text button (row, toolbar, page context) |
| `OctoBotComponent` | `mm-octobot` | Animated mascot `<img>` from library assets (`OCTOBOT_ASSET_BASE_URL`), still under reduced motion; never in rows/tiles/buttons/toasts (AB#3444, `docs/octobot.md`) |
| `EmptyStateComponent` | `mm-empty-state` | Empty (`idle`) / no-results (`look`) / error (no figure, small error icon, `detail` line, "Try again", compact below 280px in a `mm-state` container) block; `mm-list-view [emptyState]` renders it once per list, with host actions from `mmListViewEmptyActions` (AB#7628); `mm-list-view` shows the error variant itself when a read fails (AB#8806) |

### EntitySelectInput: emptying the input clears the value

`mm-entity-select-input` is a CVA whose value is the selected entity. An empty `valueChange` - Kendo's
built-in clear button (`[clearButton]="true"`) or a field emptied by hand - resets the value to `null`
and emits `entityCleared` once. Typing other text over a selected entity does not clear it; the value
changes only when another entity is picked. A search result that arrives after the field was emptied
(below `minSearchLength`) is dropped - judged by the text last seen in `filterChange`, because Kendo updates the form control only when a value is committed, never while typing - so a search still pending from before cannot refill the list and
let `onBlur()` auto-select its single match. Text below `minSearchLength` still goes into the search stream and is filtered out after `distinctUntilChanged`, so text deleted with backspace and typed again is searched again instead of being swallowed as a repeat. Pinned by `entity-select-input.component.spec.ts`.

### EntitySelectInput: `initialDisplayValue` follows the host pick (AB#7916)

`initialDisplayValue` is the display name of the pick the host holds (a pick restored from the URL or
set by the host, e.g. a MeshBoard dependent selector whose leader changed). The input follows every
change: an empty value clears the text and the selection, a new name replaces the text and drops an
entity picked in this input unless the name equals the text already shown (the host confirming a pick
made here). Host changes emit neither `entitySelected` / `entityCleared` nor the form `onChange`.
Emptying the input also clears a pick shown by name only (no entity object), emitting `entityCleared`.
Before AB#7916 empty values and any value after a pick in the input were ignored, so the MeshBoard
toolbar kept showing a room outside the picked site.

### Dialog Services Pattern

All complex dialogs use the service pattern — inject the service, call `show*()` method, get back a `DialogRef` or `Promise`:

```typescript
// Confirmation
const confirmed = await this.confirmationService.showYesNoConfirmationDialog('Title', 'Message');

// Progress
const dialogRef = this.progressWindowService.showDeterminateProgress('Title', progress$, options);

// Input
const result = await this.inputService.showInputDialog('Title', 'Label');
```

A content component that a service opens through Kendo's `WindowService` / `DialogService` must
not contain `<kendo-window-messages>` or `<kendo-dialog-messages>`. Kendo builds the content in the
injector of the `kendoWindowContainer` / `kendoDialogContainer`, outside the window that provides
its `LocalizationService`, so the directive fails with NG0201 and the dialog never opens. Pass the
titlebar texts through the settings' `messages` instead, as `MessageDetailsDialogService` and
`CkTypeSelectorDialogService` do. A spec that replaces `WindowService` with a mock does not catch
this; `message-details-dialog.service.spec.ts` opens the dialog with the real service.

Services registered via `provideMmSharedUi()`:
- `ConfirmationService`
- `FileUploadService`
- `InputService`
- `ProgressWindowService`
- `NotificationDisplayService`
- `MessageListenerService`
- `MessageDetailsDialogService`
- `EntitySelectDialogService`
- `SaveAsDialogService`
- `ImportStrategyDialogService`
- `InAppHistoryService` (started eagerly through `provideInAppHistory()`, see below)

### Data Source Pattern

For `mm-list-view` data binding, create directive extending `DataSourceBase`:

```typescript
@Directive({
  selector: "[appMyDataSource]",
  exportAs: 'appMyDataSource',
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => MyDataSourceDirective) }]
})
export class MyDataSourceDirective extends OctoGraphQlDataSource<MyType> {
  constructor() {
    super(inject(ListViewComponent));
    this.searchFilterAttributePaths = ['fieldName'];
  }

  fetchData(options: FetchDataOptions): Observable<FetchResultTyped<MyType>> {
    // ... GraphQL query ...
  }
}
```

### Unsaved Changes System

Two-level protection:
1. **Browser level** — `UnsavedChangesDirective` hooks `beforeunload`
2. **Router level** — `UnsavedChangesGuard` as `canDeactivate` guard

Components implement `HasUnsavedChanges` interface:
```typescript
export class MyComponent implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean { return this.form.dirty; }
  async saveChanges(): Promise<boolean> { /* optional save */ }
}
```

Back and Cancel buttons use `InAppHistoryService.back(fallback)`, never `location.back()`: the service keeps a depth
counter in `history.state` (`mmInAppHistoryDepth`) and goes back only to a page of the app, otherwise to `fallback` with
`replaceUrl`. On a directly opened page `location.back()` left the app and a dirty form raised the browser's
"Leave site?" prompt. Details: [docs/unsaved-changes-guard.md](docs/unsaved-changes-guard.md).

### ListViewComponent Column Types

```typescript
interface TableColumn {
  field: string;
  displayName: string;
  dataType: 'text' | 'numeric' | 'boolean' | 'booleanIcon' | 'date' | 'bytes' | 'statusIcons' | 'cronExpression' | ...;
  // ... width, sortable, filterable, hidden, etc.
  formatter?: (value: unknown, item: unknown) => string;
}
```

Status icon columns use `StatusIconMapping` for icon/color/tooltip per value.

`dataType: 'booleanIcon'` (AB#5623) renders a boolean as a check / x icon (`role="img"`,
`aria-label` = `messages.booleanIconLabel` "{column}: {value}" with `booleanYes` / `booleanNo`),
filters as boolean, and leaves `null` cells empty. `booleanIcons` overrides the icons / colours
(`false: null` = no icon for false); theme tokens `--mm-list-boolean-true-color` /
`--mm-list-boolean-false-color`.

**Responsive column behavior (`minWidth` / `hideBelow`)**

Column widths are px numbers; auto columns (no `width`) share the leftover space and — without
guards — collapse to zero once fixed-width siblings exceed the container. Two per-column knobs
prevent that:

- `minWidth` — floor for auto columns. When the leftover space per auto column drops below it,
  the column is pinned to `minWidth` and the grid overflows into a horizontal scrollbar. Also
  used as Kendo's `minResizableWidth`.
- `hideBelow` — hides the column while the list view itself (not the browser viewport) is
  narrower than the given px. Use it to declare column priority: detail columns get breakpoints,
  identity columns keep their room.

Component width is tracked via ResizeObserver. Related component inputs: `resizable`
(default `true` — drag column edges), `actionsColumnWidth` (default `220`; lists with only an
edit button + context-menu trigger should pass ~100) and `hideCheckboxesBelow` (default `600` —
the row-checkbox column disappears on phone-width hosts; pass `null` to always show it). Below
600px component width the host also gets the `mm-list-view-narrow` class: the toolbar wraps and
the search input stretches to a full row. The host element is a vertical flex
container: grant it height (e.g. `flex: 1` from the page layout) and the grid fills it, scrolling
its body internally with the pager pinned to the bottom edge.

**Card mode (`cardModeBelow`, AB#4930)**

Below this component width (px) the rows render as **stacked cards** instead of
a horizontally scrolling table: the FIRST column becomes the card's bold title
line, every other column a labeled body line (label = `displayName`; empty
values are skipped so cards stay tight; `hideBelow` is ignored because cards
have vertical room), and the actions-column buttons plus the ⋮ context-menu
trigger move into the card header. All `dataType` renderings (statusIcons,
badge, iso8601, formatter, …) are shared with the table via one cell template,
so cards and cells always look identical. While cards are active the host
carries `mm-list-view-cards`, the column headers (sorting) and the row filter
are unavailable — toolbar search, quick-view bars, paging, selection and the
context menu keep working. The row checkbox stays visible in card mode even
below `hideCheckboxesBelow`, so selection-dependent toolbar actions remain
usable on phones. Default `null` = always render the table (fully backwards
compatible); pass e.g. `[cardModeBelow]="600"` to match the narrow-toolbar
breakpoint. Styling is theme-neutral (`--kendo-color-border` /
`-primary` / `-subtle`); hosts restyle via the `.mm-card*` classes.

**Paging (`pageSize` / `autoPageSize`)**

- `pageSize` defaults to **20** (raised from 10 — ten rows left large screens half empty with a
  detached pager).
- `autoPageSize` (default `false`) enables fit-to-height paging: the component measures the grid
  content viewport and the rendered row height (ResizeObserver on host + `.k-grid-content`,
  re-measure after every load) and applies `floor(contentHeight / rowHeight)` (min 5) as the page
  size via `MmListViewDataBindingDirective.applyPageSize()`, which realigns `skip` to the new page
  grid and refetches. `pageSize` acts as the initial page size until the first measurement, so the
  very first fetch may be adjusted once. The pager's page-size dropdown is hidden in this mode —
  a manual choice would be overridden on the next resize.

**Server-binding invariants (`MmListViewDataBindingDirective`)**

- **Filter/search changes reset to page 1.** `notifyFilterChange()` (the path used by the
  dropdown/range filter cells) and the debounced text search reset `skip` to 0 before
  refetching — a changed filter changes the result set, so the old page offset would point
  into stale data or past the end. Kendo's own filter-row path already does this via its
  `dataStateChange` event; the programmatic paths must mirror it.
- **Bar-filter changes reset to page 1 via `fetchAgain({ resetSkip: true })`.** App-side
  quick-view/bar filters live in the data source, outside the Kendo state, so their change
  path is `DataSourceBase.fetchAgain()`. Data sources MUST pass `{ resetSkip: true }` when
  their own filters changed — the directive then resets `skip` to 0 and persists the reset
  (same invariant as above). A plain `fetchAgain()` (data refresh) keeps the current page.
- **Out-of-range pages self-heal.** When a fetch fails and
  `DataSourceBase.isPageOutOfRangeError(err)` says the page offset lies beyond the result
  set (e.g. a persisted `skip` restored against filters that now match fewer rows — the
  OctoMesh API rejects that with an `INCOMPLETE_SLICE` GraphQL error, detected by
  `OctoGraphQlDataSource`'s override in octo-ui), the directive resets to page 1, persists
  it and refetches once (`skip === 0` cannot be out of range, so no loop). Without this the
  grid would silently keep showing the PREVIOUS rows under the NEW filters.
- **`rebind()` cancels the previous in-flight fetch** before starting a new one. Overlapping
  fetches (sort/page click while a load is in flight, autoPageSize measurement refetch)
  would otherwise race last-response-wins, letting a stale response overwrite newer data.
- Sort and filter state survive paging and `applyPageSize()` — covered by
  `mm-list-view-data-binding.directive.spec.ts` (real Kendo grid + directive harness).

**State persistence (`persistListState` / `listStateKey` / `ListStateService`)**

The user's sort, row filter, free-text "search all columns" value and current
page **survive navigation and browser restarts** so lists no longer reset on
every visit. **On by default** for every `mm-list-view` in every app.

The free-text search lives outside the Kendo `state` (it is passed to
`fetchData` as `textSearch`), so it is persisted separately: the directive
saves `_textSearchValue` alongside the state and, on restore, both carries it
into the initial fetch and mirrors it into the search box via
`ListViewComponent.restoreSearchValue()`.

- `MmListViewDataBindingDirective.restoreState()` runs in `ngOnInit` **before**
  the first `rebind()`, so the initial fetch already carries the remembered
  sort/filter/skip (via the inherited Kendo setters). It persists again from
  `onStateChange` (header sort, filter row, pager), `notifyFilterChange`
  (dropdown/range filter cells) and `applyPageSize`.
- `ListStateService` (`services/list-state.service.ts`, `providedIn: 'root'`)
  stores a single `localStorage` blob `mm-list-view-state` = `{ [key]: { sort,
  filter, skip } }`, mirroring `WindowStateService`. Every access is guarded —
  a corrupt/unavailable store falls back to no state, never breaking a list.
- **`take`/`pageSize` is deliberately not persisted** — in `autoPageSize` mode
  it is re-derived from the viewport each load; restoring it would fight the
  measurement.
- **Date filter values** are `Date` objects; `JSON` round-trips them to ISO
  strings, so `ListStateService.load()` re-hydrates ISO-8601 strings back to
  `Date` (the Kendo date filter cell needs a real `Date` or date filtering
  breaks after restore).
- **Key:** `listStateKey` if set, else the current route path (without query
  string), which is stable per list page. Set an explicit `listStateKey` when
  two lists share a route, or to keep state stable across a route rename.
- **Opt out** a transient/embedded list with `[persistListState]="false"`.
- Coarse app-side "quick view" bars (e.g. an Active/Done/All toggle, a category
  or date-range filter held in an app signal, not in the Kendo grid state) are
  the host app's own state. It can persist them under the **same list key** via
  `ListStateService.saveExtra(key, value)` / `loadExtra<T>(key)` — stored as an
  opaque `extra` blob merged into the same entry as the grid state (neither
  clobbers the other).

**Toolbar actions (`leftToolbarActions` / `rightToolbarActions`, AB#4897)**

Each `CommandItem` renders depending on its shape:

- `children` **and** `onClick` → **`kendo-splitbutton`**: the main segment fires
  `onClick`, the arrow opens the children (e.g. a "New ▾" with variants).
- `children` without `onClick` → `kendo-dropdownbutton` (a pure menu group).
- otherwise a plain button.

Toolbar-specific `CommandItem` fields: `fillMode` (default `'solid'`; use
`'flat'` for low-emphasis controls such as an icon-only overflow "…" menu — an
item with `svgIcon`, empty `text` and `children`) and `tooltip` (title
attribute, falls back to `text`; set it on icon-only items).

An `isDisabled` **callback on a toolbar item receives the current checkbox
selection** (always an array of row items, possibly empty) — use
`isDisabled: (sel) => !Array.isArray(sel) || sel.length === 0` to grey out
selection-dependent actions instead of answering an empty-selection click with
a hint message. In the actions column and context menu the callback receives
the single row item, as before.

**Actions column width (`actionsColumnWidth`, AB#3444)**

Default 220, and the value passed is a **minimum request, not the final width**.
The component raises it to whatever the column actually needs, because sizing it
by eye goes wrong in both directions:

- **Header floor, 90px.** The title is a translated word: at the grid's header
  font "Actions" needs 73px once cell padding is counted, German "Aktionen" 83px,
  Spanish "Acciones" 82px. Three Studio lists passed 70 and rendered "ACTIO…".
- **Content floor, computed.** `21 + n × 36 + (n − 1) × 6` for n buttons —
  measured off a rendered command cell. n is one per non-separator
  `actionCommandItems` entry plus the context-menu button when
  `contextMenuType` is `'actionMenu'`. Item visibility is per row, so the width
  uses the worst case; an archives row with three buttons needs 141px, and 90
  clipped the third.

Pass a larger value when you want more room; passing a smaller one has no
effect. If the button metrics ever change, the three constants at the top of the
component are the single place to correct.

**Host filter controls in the toolbar (`mmListViewFilters`, AB#3444)**

A page's scope/filter controls — view switches, "only in clarification"
toggles — belong in the same band as the table's search and options, because
they steer the same table. Project them with the `ListViewFiltersDirective`:

```html
<mm-list-view …>
  <ng-template mmListViewFilters>
    <kendo-buttongroup selection="single" [attr.aria-label]="'View' | translate">…</kendo-buttongroup>
  </ng-template>
</mm-list-view>
```

They render between the host's toolbar actions and the search box, with a
vertical rule separating them from those actions (drawn only when there are
actions to separate from). Both groups sit on the left of the same band but do
different things — the actions act on records, the filters change what the list
shows. A directive
rather than plain `<ng-content>`: the toolbar itself is a
`kendoGridToolbarTemplate`, and projected content cannot be placed inside an
`<ng-template>` — the TemplateRef is captured and rendered with
`ngTemplateOutlet` instead.

Worth knowing when a page has MANY filters (the Meshmakers App's transactions
list carries six: view, category, period, from/to dates, clarification): that
is more than the band can hold, and such a page is better off keeping a filter
strip of its own. The slot suits the two-or-three-control case.

**Actions in the empty state (`mmListViewEmptyActions`, AB#7628)**

A list whose `[emptyState]` is set can offer the page's primary command inside
the empty block, below the text, so an empty page is not a dead end:

```html
<mm-list-view [emptyState]="{ title: 'No customers yet', text: 'Create the first customer.' }" …>
  <ng-template mmListViewEmptyActions>
    <button kendoButton type="button" themeColor="primary" (click)="create()">New customer</button>
  </ng-template>
</mm-list-view>
```

The template is rendered only in the `empty` variant, after loading settled: not
while the list loads, not in the `no-results` variant (a search or host filter is
active, so the list is not empty) and not with `[emptyTemplate]` or without
`[emptyState]`. Without the template the empty block is unchanged (no wrapper
element). The buttons sit in `.mm-list-view-empty-actions` (centred, wrapping,
`--theme-space-2` gap), the same layout as the Studio's `empty-actions`. A
directive for the same reason as `mmListViewFilters`: the empty block lives in a
`kendoGridNoRecordsTemplate`. The toolbar button stays; the empty-state button is
a second way to the same command.

The action row stops the propagation of `keydown`, except Escape, which still
reaches the page (an enclosing dialog closes from the action). The no-records row sits
inside the grid table, and Kendo's grid keyboard navigation (on by default)
takes Enter and Space for its active cell: after tabbing from a header cell to
the button, Enter moved the focus back to the header and the click never fired.
The default action is not prevented, so the browser still clicks the button
and Tab still moves on.

**Built-in commands (`collapseCommandsBelow`, AB#3444)**

The toolbar's own command group — row filter, Excel, PDF, CSV, reset filters,
refresh — lays each command out as an icon button while there is room, and
collapses all of them into a single overflow `kendo-dropdownbutton` once the
list gets narrow. Reaching a command in one click beats hiding it behind a menu
whenever the space exists, so this is width-driven rather than a host opt-in:
every app behaves the same at the same size.

The threshold is `collapseCommandsBelow` (default `900`), measured against the
component's **own** width via its existing `ResizeObserver`, not the viewport —
expanding or collapsing the app drawer changes a list's available width by
~240px without the window ever resizing.

In card mode the **row filter command is omitted**: cards have no column
headers for a filter row to appear in, and the grid already drops `filterable`
there, so the button offered to toggle something that cannot exist. Reset
filters deliberately stays, or a filter set before the switch to cards could
never be cleared.

Hosts must not render their own "clear filters" control next to the list — the
reset command is part of this group and belongs to the table, not to the page.

The collapsed menu is told apart from a host's own overflow group two ways, and
both matter because the toolbar can wrap them onto the same row:

- **Icon:** `slidersIcon`, not an ellipsis. Host overflow groups conventionally
  use the vertical ellipsis, and two "more" menus side by side say nothing about
  which holds what. These commands are the table's *options*, so the icon says
  so.
- **Position:** the menu carries `.mm-toolbar-commands`, which pins it to the
  right of its row in the narrow layout. The narrow layout hides
  `kendo-grid-spacer`, and without the pin the menu would slide up against the
  host's overflow button.

**Export of all rows (`exportPageSize` / `exportRowLimit` / `pdfExportRowLimit`, AB#8122, AB#8630)**

Excel and PDF export all rows of the current filter, search and sort. `ListViewComponent.runExport()`
(laid-out buttons and the collapsed menu both go through `onCommand`; the Kendo
`kendoGridExcelCommand` / `kendoGridPDFCommand` directives are no longer used) works like this:

- Grid holds every row (`grid.data.data.length >= total`: client-side data or one page) → export as
  before, no request.
- Otherwise `MmListViewDataBindingDirective.fetchAllRowsForExport(pageSize, limit)` queries the data
  source with a **copy** of the state (sort, filter, group, text search) — sequential pages via
  `fetchAllRowsForExport()` in `list-view/list-view-export.ts`, stopping at `min(totalCount, limit)`
  or an empty page. It never calls `setLoading`, never sets `grid.data`, never persists state.
- Excel: `<kendo-grid-excel [fetchData]="excelExportData">` returns the fetched rows (one-shot) or
  the grid's rows.
- PDF: `preparePdfExport(rows)` + `pdfComponent.allPages = true` for the synchronous start of
  `saveAsPDF()`. Kendo's all-pages export emits two page changes; `onStateChange` intercepts both:
  the first shows the fetched rows (no request), the second puts back the previous `grid.data`
  (no request, state untouched). `cancelPdfExport()` drops a preparation Kendo did not start.
- Limit reached → `MessageService.showWarning` ("Export limited to N of M rows." / PDF variant).
  Fetch error → `MessageService.showError(exportFailed)`, no file.
- CSV (AB#8123): `writeExport('csv')` → `buildCsv()` / `downloadCsv()` in `list-view/list-view-csv.ts`
  (BOM, header = Excel titles, RFC 4180 quoting, CRLF; `csvSeparator`, `csvLocale` — `undefined` =
  `LOCALE_ID`, `null` = neutral; `formatter` wins and its text is never parsed again; only raw ISO 8601 strings of
  `date`/`iso8601` columns are parsed; `numeric` columns with `format` use its digits, AB#8836). Same limit and
  messages as Excel. Specs: `list-view-csv.spec.ts`, CSV block of `list-view-export.component.spec.ts`.
- Excel display values (AB#9857): `excelExportData` keeps the rows it hands Kendo in `excelWorkbookRows`;
  the grid's `(excelExport)` → `onExcelExport()` → `applyExcelDisplayValues()` (`list-view/list-view-excel.ts`)
  rewrites the data cells of Kendo's workbook (same rules as CSV: `formatter` text as text; `numeric` + `format` →
  number + Excel format via `excelNumberFormat`; raw `date`/`iso8601` → `Date` cell + format via
  `ExcelDateFormats`, `LOCALE_ID`). Changes nothing when the data rows do not match the rows. Specs:
  `list-view-excel.spec.ts`, "Excel display values" block of `list-view-export.component.spec.ts` (writes the xlsx
  with Kendo's `Workbook` and reads the cells back).
- PDF (AB#8630): `writePdf()` first awaits `loadPdfExportFont()` (`list-view/list-view-pdf-font.ts`: dynamic
  `import('./list-view-pdf-font-data')` — a lazy chunk with DejaVu Sans regular + bold as base64, generated by
  fontTools `pyftsubset`, command in the file header — then `pdf.defineFont` with blob URLs and `FontFace`
  registration; resolves `false` and falls back to the standard fonts on failure). The export commands stay disabled
  meanwhile (`exportProgress` = preparing). The PDF columns have a `kendoGridCellTemplate` that prints
  `getPdfCellText()` (formatter → `date`/`iso8601` via `ListViewDateFormatter` → text). Kendo draws from a clone
  of the table appended to `<body>` (`div.k-grid-pdf-export-element > div.k-grid > table`), so the PDF styles in
  `list-view.component.scss` are global (`::ng-deep .k-grid-pdf-export-element`), never `:host`-scoped; they set
  `"DejaVu Sans"`, 10px and compact b/w cells (about 15 rows per A4 page). `pdfExportRowLimit` default 1000 (`DEFAULT_PDF_EXPORT_ROW_LIMIT`) is measured: Kendo's
  layout and drawing run synchronously on the main thread; keep the longest block ≲10 s on a developer machine.
- `date` cells (AB#8630): `getDateText()` → `ListViewDateFormatter` (`list-view/list-view-date.ts`): one line,
  `LOCALE_ID`, date-only strings as calendar days, `column.format` as Angular date format with Intl fallback. Also
  used for the cell title. `iso8601` cells keep the `DatePipe`.
- Specs: `list-view-date.spec.ts`, `list-view-date-cells.spec.ts`, `list-view-pdf-font.spec.ts` (font has the Latin
  glyphs, loaded once), `list-view-export.spec.ts` (paging, limit, error, client-side, sequential) and
  `list-view-export.component.spec.ts` (component flow, grid state untouched, PDF interception).

**Reset filters button (`resetFilters` output)**

A toolbar "Reset Filters" button (`filterClearIcon`) sits next to the reload
button. It calls `MmListViewDataBindingDirective.resetState()` — clears row
filter, sort, free-text search and page, and **drops the persisted entry**
(incl. the app `extra`) so nothing is restored next visit — then emits the
`ListViewComponent.resetFilters` output. The host binds `(resetFilters)` to
reset its own quick-view/bar-filter signals back to their defaults. Tooltip
text: `ListViewMessages.resetFilters`.

**Total count (`DataSourceBase.totalCount`)**

`DataSourceBase` exposes a readonly signal `totalCount` (`null` before the first result), kept
current by `MmListViewDataBindingDirective` from each fetch's `totalCount`. Host pages can bind it
(e.g. a header badge showing "14 Data Flows") without issuing a second query:
`<span>{{ dir.totalCount() }}</span>` via the exported data-source directive reference.

**Custom cell formatting (`formatter`)**

Use the optional `formatter` callback when the standard `dataType` rendering is not enough — currency, units, conditional labels, etc. The callback receives the raw field value and the full row item, and returns the cell's display string. Filtering and sorting still operate on the underlying field, so a numeric column with a currency formatter still sorts numerically and filters via the numeric input cell.

```typescript
{
  field: 'grossTotal',
  dataType: 'numeric',
  formatter: (value) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' })
    .format(Number(value))
}
```

### Styling

All components use **neutral, theme-agnostic defaults**. Host applications override via CSS custom properties or `::ng-deep`. No hardcoded theme colors in the library.

### Window sizing (`WindowStateService`)

`resolveWindowSize(dialogKey, defaults, min?)` resolves a dialog's opening size
from the per-session persisted state (sessionStorage `mm-window-states`) with
two guards:

- **Sub-min stored sizes** fall back to the caller's defaults (presumed
  corrupt captures), never clamp-to-min — clamping would trap the dialog at
  min permanently.
- **Viewport clamp:** the resolved size (defaults OR stored) is clamped to the
  current viewport minus a 24px margin per side, so a large default or a size
  captured on a bigger monitor can never push the dialog's action bar below
  the fold on small resolutions. The clamp deliberately wins over the dialog's
  minWidth/minHeight; stored sizes stay untouched, so returning to a larger
  screen restores them. Tests pin the protected `viewportSize()` seam rather
  than the jsdom window, so specs that assert verbatim dialog dimensions must
  pin it to a large screen:
  `vi.spyOn(service as unknown as { viewportSize: () => WindowDimensions }, 'viewportSize').mockReturnValue({ width: 1920, height: 1080 })`.

## Key Development Patterns

1. **Service-based dialogs** — Dialogs opened via injected services, not direct component instantiation
2. **ControlValueAccessor** — CronBuilder integrates with reactive forms via CVA
3. **Data source abstraction** — `DataSourceBase` handles pagination/filtering/sorting for list views
4. **Environment providers** — `provideMmSharedUi()` registers all services at app level
5. **Command pattern** — ListViewComponent uses `CommandItem` for toolbar/context menu actions
6. **i18n without a framework** — library texts are English defaults; hosts translate them through
   the optional `MM_TRANSLATE` / `MM_LANGUAGE` tokens (`mmT` pipe, `injectMmT()`) or fill the
   existing `*_MESSAGES` tokens with `liveMessages()`. Never add an ngx-translate dependency to a
   library. Library translations live in `i18n/en.json` + `de.json` (namespace `MM.<LIB>.*`),
   checked by `npm run i18n:check` (AB#6163, [docs/i18n.md](docs/i18n.md))

## Detailed Documentation

- [Time Range Picker](docs/time-range-picker.md) — Full API, configuration, examples
- [i18n hook](docs/i18n.md) — `MM_TRANSLATE`, `MM_LANGUAGE`, `mmT`, `liveMessages`, library JSON files
- [Unsaved Changes Guard](docs/unsaved-changes-guard.md) — Implementation guide with checklists
- [Progress Window Usage](src/lib/progress-window/USAGE.md) — Examples, migration guide
