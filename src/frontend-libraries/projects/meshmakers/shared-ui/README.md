# @meshmakers/shared-ui

Angular UI component library for OctoMesh Platform applications.

Provides reusable components, dialog services, data sources, pipes, and guards for building consistent UIs across OctoMesh frontend applications.

**Note:** This library requires a [Kendo UI for Angular](https://www.telerik.com/kendo-angular-ui) license.

Part of the [@meshmakers](https://www.npmjs.com/org/meshmakers) package ecosystem.

## Installation

```bash
npm install @meshmakers/shared-ui
```

### Environment Setup

Register all services via the environment provider:

```typescript
import { provideMmSharedUi } from '@meshmakers/shared-ui';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMmSharedUi(),
    // ...
  ]
};
```

## Build & Test

```bash
# Build
npm run build:shared-ui

# Lint
npm run lint:shared-ui

# Run tests
npm run test:shared-ui
```

## Architecture

```
shared-ui/
├── src/
│   ├── public-api.ts                          # Public API exports
│   └── lib/
│       ├── list-view/                         # Configurable grid/table
│       │   ├── list-view.component.ts|html|scss
│       │   └── list-view.model.ts             # TableColumn, StatusIconMapping
│       ├── base-form/                         # Form wrapper with save/cancel
│       │   └── base-form.component.ts|html|scss
│       ├── base-tree-detail/                  # Tree + detail panel layout
│       │   └── base-tree-detail.component.ts|scss
│       ├── tree/                              # Hierarchical tree view
│       │   └── tree.component.ts|html|scss
│       ├── cron-builder/                      # Visual cron expression editor
│       │   ├── cron-builder.component.ts|html|scss
│       │   ├── cron-builder.models.ts
│       │   ├── cron-parser.service.ts
│       │   ├── cron-humanizer.service.ts
│       │   └── cron-builder.constants.ts
│       ├── time-range-picker/                 # Flexible time range selector
│       │   ├── time-range-picker.component.ts|html|scss
│       │   ├── time-range-picker.models.ts
│       │   └── time-range-utils.ts
│       ├── copyable-text/                     # Text with copy-to-clipboard
│       │   └── copyable-text.component.ts|html|scss
│       ├── entity-select-input/               # Entity autocomplete input
│       │   └── entity-select-input.component.ts
│       ├── entity-select-dialog/              # Entity selection modal
│       │   ├── entity-select-dialog.component.ts
│       │   ├── entity-select-dialog.service.ts
│       │   └── entity-select-dialog-data-source.ts
│       ├── confirmation-window/               # Confirmation dialog
│       │   └── confirmation-window.component.ts|html
│       ├── input-dialog/                      # Text input dialog
│       │   └── input-dialog.component.ts|html|scss
│       ├── progress-window/                   # Progress dialog
│       │   ├── progress-window.component.ts|html|scss
│       │   ├── progress-window.service.ts
│       │   └── USAGE.md
│       ├── upload-file-dialog/                # File upload dialog
│       │   └── upload-file-dialog.component.ts|html
│       ├── save-as-dialog/                    # Save-as dialog
│       │   ├── save-as-dialog.component.ts
│       │   ├── save-as-dialog.service.ts
│       │   └── save-as-dialog-data-source.ts
│       ├── import-strategy-dialog/            # Import strategy dialog
│       │   ├── import-strategy-dialog.component.ts|html
│       │   └── import-strategy-dialog.service.ts
│       ├── message-details-dialog/            # Message details dialog
│       │   ├── message-details-dialog.component.ts
│       │   └── message-details-dialog.service.ts
│       ├── data-sources/                      # Base data source classes
│       │   ├── data-source-base.ts
│       │   ├── data-source-typed.ts
│       │   ├── hierarchy-data-source-base.ts
│       │   └── hierarchy-data-source.ts
│       ├── guards/                            # Unsaved changes protection
│       │   ├── unsaved-changes.interface.ts
│       │   ├── unsaved-changes.guard.ts
│       │   └── unsaved-changes.directive.ts
│       ├── directives/
│       │   └── mm-list-view-data-binding.directive.ts
│       ├── pipes/
│       │   ├── pascal-case.pipe.ts
│       │   └── bytes-to-size.pipe.ts
│       ├── models/
│       │   ├── fetchResult.ts                 # FetchResult, FetchResultTyped<T>
│       │   ├── confirmation.ts                # ConfirmationWindowData, DialogType
│       │   ├── progressValue.ts               # ProgressValue
│       │   ├── inputDialogResult.ts
│       │   ├── importStrategyDto.ts
│       │   └── node-dropped-event.ts
│       ├── services/
│       │   ├── confirmation.service.ts
│       │   ├── file-upload.service.ts
│       │   ├── input.service.ts
│       │   ├── notification-display.service.ts
│       │   └── message-listener.service.ts
│       └── svg-icons.ts                       # Kendo SVG icon re-exports
├── docs/
│   ├── time-range-picker.md                   # Time Range Picker guide
│   └── unsaved-changes-guard.md               # Unsaved Changes Guard guide
```

## Components

### ListViewComponent (`mm-list-view`)

Configurable data grid with Kendo Grid integration.

**Features:** Pagination, sorting, filtering, row selection, search, context menus, action menus, Excel/PDF export, toolbar actions, column types (text, numeric, boolean, date, bytes, status icons, cron expressions).

Empty state (AB#3444): `[emptyState]="{ title, text }"` shows the shared `mm-empty-state` (OctoBot `idle`) for a list without records and the "no results" variant (OctoBot `look`) while a search or filter is active; `[emptyTemplate]` replaces it. Without either the list keeps the plain "No records available." line. Actions inside the empty state (AB#7628): an `<ng-template mmListViewEmptyActions>` child renders its buttons below the text of the `empty` variant only (not while loading, not in the "no results" variant); without it the block is unchanged. Failed read (AB#8806): when the fetch fails, the list shows the error variant with the server reason (`CODE: message`) and "Try again" instead of rows, empty state and pager; texts via `ListViewMessages.loadErrorTitle` / `loadErrorText` / `loadErrorRetry`, app-wide via the token `MM_LIST_VIEW_MESSAGES` (details: [OctoBot](docs/octobot.md)).

Toolbar actions (`leftToolbarActions` / `rightToolbarActions`, AB#6211) render **flat and neutral** by default: a page has exactly one solid primary action and it sits in the page header (`[mmPageActions]`, Studio action guideline §9). Set `primary: true` on a `CommandItem` only for a list without a page header (the list is the page). A toolbar action with `isDisabled` + `disabledReason` — plain, split or dropdown button — stays focusable (`aria-disabled`), announces the reason (`aria-describedby`), shows it in the tooltip ("Run scripts — No fixup scripts to run") and as a hint bubble on keyboard focus; clicks and the menu are blocked. A `disabledReason` callback receives the current selection.

Cell tooltips (AB#6168): `TableColumn.cellTitle?: (item) => string | null | undefined` gives a grid cell (and its card-mode line) a native `title` tooltip, e.g. the raw identifier behind a translated enum label (`{ field: 'state', formatter: v => label(v), cellTitle: row => row.state }`). It is called on every render like `formatter`, so it follows a language switch. A non-empty string wins over the `truncate` tooltip; `null`, `undefined` or `''` fall back to it (no `title` without `truncate`). CSV, Excel and PDF exports ignore it.

Export of all rows (AB#8122): the Excel and PDF export contain **all rows of the current filter, search and sort**, not only the page on screen. With server-side paging the list fetches the rows through its data source in sequential requests (never in parallel) while the list stays usable; the toolbar shows "Exporting N of M rows…". A failed request shows an error notification and writes no file. A list whose grid already holds every row (client-side data, a single page) exports those rows without another request. The grid's page, sort, filter and the persisted list state do not change.

| Input | Default | Meaning |
|-------|---------|---------|
| `exportPageSize` | `2000` | Rows per export request |
| `exportRowLimit` | `50000` | Maximum rows of an export; a larger result is cut to the first N rows with the warning "Export limited to N of M rows." |
| `pdfExportRowLimit` | `1000` | Maximum rows of a PDF export. Kendo lays out every row and draws the PDF in one synchronous run that blocks the tab, so the limit is measured (AB#8630, see below); the warning names this limit and points to the Excel export |
| `excelExportFileName` / `pdfExportFileName` / `csvExportFileName` | `Export.xlsx` / `Export.pdf` / `Export.csv` | File names |
| `csvSeparator` | `;` | CSV field separator (`;` opens in columns in German Excel) |
| `csvLocale` | app `LOCALE_ID` | Locale of numbers and dates in the CSV (`de-AT`: `1234,5`, `31.12.2025 23:45:00`); `null` = locale-neutral (`1234.5`, ISO 8601) |

CSV export (AB#8123): "Export to CSV" sits next to Excel and PDF and uses the same all-rows fetch, row limit and messages. The file is UTF-8 with byte order mark, has a header row with the column titles (as in Excel), RFC 4180 quoting (fields with the separator, a quote or a line break are quoted, quotes doubled) and CRLF line ends. A column `formatter` wins over the raw value and its text is written exactly as the list shows it, never parsed as a date again (AB#8836: a formatted `01.11.2026` used to come out as 11 January). Raw ISO 8601 strings of `date` / `iso8601` columns without a formatter are written as dates in `csvLocale` (`dd.MM.yyyy HH:mm:ss` style of the locale, a date-only `2025-06-01` as the day only; without a locale ISO 8601); any other text in such a column stays text. A `numeric` column without a formatter is written with its display format `format` (Angular digits info such as `1.2-2`): those digits, the decimal sign of `csvLocale`, no grouping, and no minus for a value that rounds to zero (`-1.87e-11` is `0,00`); without `format` the raw number is written (up to 15 decimals). Text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'` so spreadsheets do not run it as a formula (plain numbers such as `-12,5` stay unchanged). 35,040 rows build in about 0.1 s (1.5 MB for four columns).

Excel display values (AB#9857): the Excel export shows the cells as the list does, with the same rules as the CSV export, and keeps numbers and dates calculable. A column `formatter` wins and its text is written as a text cell exactly as shown. A `numeric` column with a display `format` (Angular digits info) and no formatter keeps the number and gets the matching Excel number format with grouping (`1.2-2` is `#,##0.00`, `1.0-3` is `#,##0.###`); Excel shows it with the grouping and decimal signs of the user's Excel. Raw values of `date` / `iso8601` columns without a formatter (ISO 8601 strings, `Date` objects, epoch milliseconds) become real Excel date cells: with the column `format` translated to an Excel date format when it is a custom Angular pattern (`dd.MM.yyyy HH:mm` is `dd.mm.yyyy hh:mm`), otherwise in the date format of `LOCALE_ID` the list uses (`dd.mm.yyyy hh:mm:ss` for `de-AT`; the day only for a date-only `2025-06-01`, for a named date-only format such as `mediumDate`, and for an `iso8601` column without `format`, which the list shows through `DatePipe`'s `mediumDate`). The cell always holds the full date and time. Not the same as the list: a named time-only format (`shortTime`, `mediumTime`) shows only the time in the list but date and time in Excel, and a custom format Excel cannot show the same way (a minute without an hour or seconds next to it, which Excel would read as the month) falls back to the locale default. Any other text in such a column stays text. Every other column keeps the raw field value. Logic: `list-view/list-view-excel.ts` (`applyExcelDisplayValues`), applied in the grid's `(excelExport)` event.

PDF export (AB#8630): `date` and `iso8601` columns print in one line, locale-aware (`LOCALE_ID`; `31.12.2025 23:45:00` in `de-AT`, a date-only value `2025-03-01` as `01.03.2025`; a column `format` is applied as an Angular date format), a column `formatter` wins, every other value prints as text. The PDF embeds DejaVu Sans (regular and bold, subset to Latin-1, Latin Extended-A and common punctuation, about 34 KB each), so umlauts, ß and other Latin characters print; the standard PDF fonts have no glyphs for them. The font data is a lazy chunk (about 91 KB, 37 KB compressed) loaded on the first PDF export, never at start-up; it is registered with Kendo (`pdf.defineFont`, which also maps `sans-serif`/`Arial` to it) and as a document font so the layout uses the same metrics. License: `fonts/licenses/dejavu-LICENSE.txt`. Grid cells of `date` columns use the same formatting (before AB#8630 they showed the raw `Date.toString()`). The PDF styles (black and white, 10px, compact cells) are global rules on `.k-grid-pdf-export-element`, the clone of the table Kendo draws from. Measured on the demo page (35,040 rows, four columns, Chrome): longest main-thread block 1.4 s for 500 rows, 4.6 s for 1,000 (default), 14.7 s for 2,000, 73 s for 5,000.

Messages (`ListViewMessages`, all optional): `exportToCsv`, `exportPreparing`, `exportProgress` (`{fetched}`, `{total}`), `exportLimited` / `pdfExportLimited` (`{limit}`, `{total}`), `exportFailed`. The warning and error go through `MessageService` (shown by `MessageListenerService`).

The toolbar's "Reset Filters" button only appears while something narrows the default view: a row filter, a column sort, a free-text search, or host-side filters. Hosts with their own quick-view/bar filters announce them via `[hasExternalFilters]="myBarFilterIsSet"` so the button shows (and `(resetFilters)` lets them clear those filters when it is clicked).

```html
<mm-list-view
  appMyDataSource
  #dir="appMyDataSource"
  [sortable]="true"
  [rowFilterEnabled]="true"
  [searchTextBoxEnabled]="true"
  [selectable]="{mode: 'single', enabled: true}"
  [pageable]="{buttonCount: 3, pageSizes: [10, 20, 50, 100]}"
  [pageSize]="20"
  [columns]="columns"
  [contextMenuCommandItems]="contextMenu"
  [leftToolbarActions]="toolbarActions"
  (rowClicked)="onRowClicked($event)">
</mm-list-view>
```

Row menu items (`contextMenuCommandItems`) of the row's "…" button (`contextMenuType: 'actionMenu'`, the default) are
evaluated per row: `isDisabled(row)` disables an item, a synchronous `isVisible(row) === false` leaves it out of that
row's menu (separators around hidden items collapse; a row whose items are all hidden opens no menu), so a menu can offer
"Show progress" instead of "Start" while a row's job runs. The right-click mode (`contextMenuType: 'contextMenu'`) still
shows the static list. In card mode (`cardModeBelow`) every column after the first gets a labelled line when it has a
value; set `alwaysShowInCards` on a `component` column whose component shows data that is not a field of the row.

### BaseFormComponent (`mm-base-form`)

Form wrapper with save/cancel buttons, title, validation, and unsaved changes detection.

```html
<mm-base-form [form]="form" [config]="formConfig" (saveForm)="onSave()" (cancelForm)="onCancel()">
  <!-- Form fields -->
</mm-base-form>
```

### CronBuilderComponent (`mm-cron-builder`)

Visual cron expression editor with 6-field format support, preset quick-selects, human-readable descriptions, next execution preview, and `ControlValueAccessor` integration.

A stored expression opens on the tab whose generated expression describes the same schedule, field by field; the
comparison (`CronParserService.isEquivalent`) reads Quartz notations as their standard form: `?` as `*`, `0/N` and
`*/1` in the second, minute and hour fields as `*/N` and `*`, day names (`MON-FRI`) as numbers (`1-5`). So
`0 * * * * ?` opens on Minutes ("Every minute"), `0 0/5 * * * ?` on Minutes ("Every 5 minutes") and
`0 0 12 ? * MON-FRI` on Daily (weekdays at 12:00). An expression no tab writes in the same notation opens on Custom
with its fields as stored, never on a tab's default; that includes the same days in another order or spelling
(`SAT,SUN`, where the Daily tab writes `0,6`), and a value the builder cannot read at all (another field count, such
as the five-field `*/5 * * * *`, whose Custom fields then start with second `0`). The builder shows and keeps the stored text until the user changes the schedule,
also when the host writes a new value into a builder the user already worked with (one builder reused for several records);
only then does it write the expression the selected tab generates.

`config` is a signal input: binding a new `CronBuilderConfig` object, for example with another `locale`
(`'en'` | `'de'`) after a language switch, re-describes the schedule and re-filters the tabs at once, without
touching the value. Mutating the bound object in place is not seen; bind a new object.

Validation errors follow the builder's texts (`messages` input or the host translation under
`MM.SHARED_UI.CRON_BUILDER`): a known error of the cron parser (a value or a range outside the field's range,
invalid characters) gets its own text (`valueOutOfRange`, `rangeOutOfRange`, `invalidCharacters`), any other parser
error shows `invalidExpression`. The parser's own English message stays in `CronValidationResult.detail` and is the
tooltip of the error line.

### TimeRangePickerComponent (`mm-time-range-picker`)

Flexible time range selector with Year, Quarter, Month, Relative, and Custom modes. Outputs both `Date` objects and ISO 8601 strings.

See [Time Range Picker Documentation](docs/time-range-picker.md) for detailed API and examples.

### TreeComponent (`mm-tree`)

Hierarchical tree view with Kendo TreeView, drag-drop support, and expandable nodes.

### CopyableTextComponent (`mm-copyable-text`)

Display text with a one-click copy-to-clipboard button.

### Actions (`mm-row-actions`, `mm-action-button`)

Row, toolbar and page actions from one shared `MmAction` definition (id, label, icon, danger,
disabled reason, visible): icon buttons with tooltip and a row-specific accessible name, max. 3
inline slots with a "More actions" menu, focusable disabled actions that announce their reason,
and a canonical verb→icon map (`MM_ACTION_ICONS`). See [Actions](docs/actions.md).

```html
<mm-row-actions [actions]="actionsFor(row)" [rowLabel]="row.name" (triggered)="onAction($event, row)" />
<mm-action-button [action]="refresh" context="toolbar" (triggered)="reload()" />
```

### OctoBot (`mm-octobot`, `mm-empty-state`)

The meshmakers mascot as a small animated pixel-art image (`idle`, `blink`, `look`, `swim`,
`thinking`, `wave`; `sm`/`md`/`lg`), loaded by URL from the library assets (copy
`node_modules/@meshmakers/shared-ui/assets/octobot` to `/assets/octobot` in `angular.json`;
base URL via `OCTOBOT_ASSET_BASE_URL`). Decorative unless labelled; still frame under
`prefers-reduced-motion`. `mm-empty-state` is the shared empty / no-results / error block, and
`mm-list-view [emptyState]` renders it once per list. Placement rules (never in rows, tiles,
buttons, toasts or errors): see [OctoBot](docs/octobot.md).

```html
<mm-octobot animation="wave" size="md" playOnce />
<mm-list-view [emptyState]="{ title: 'No data flows yet', text: 'Create your first data flow.' }" ...></mm-list-view>
```

### EntitySelectInputComponent (`mm-entity-select-input`)

Autocomplete input for entity selection with dialog fallback.

### OperationProgressComponent (`mm-operation-progress`) and `OperationProgressWindowService`

State, progress and outcome of one long-running operation (running with a determinate or indeterminate bar,
succeeded with download and expiry, failed with code and message, outcome unknown, no longer available); no cancel.
The window service opens it in a closable dialog that stays open after the operation finished (AB#8448). See
`src/lib/operation-progress/USAGE.md`.

## Dialog Services

All complex dialogs are opened via injected services:

| Service | Method | Description |
|---------|--------|-------------|
| `ConfirmationService` | `showYesNoConfirmationDialog()` | Yes/No confirmation |
| | `showYesNoCancelConfirmationDialog()` | Yes/No/Cancel with result |
| | `showOkCancelConfirmationDialog()` | Ok/Cancel confirmation |
| | `showOkDialog()` | Ok-only information dialog |
| | `showDestructiveConfirmationDialog(title, message, confirmLabel, cancelLabel = 'Cancel')` | Destructive action: verb labels (e.g. Rotate / Cancel), confirming button styled as danger |

All confirmation dialogs are `min(320px, 100vw − 32px)` to `min(560px, 100vw − 32px)` wide, so a long message wraps instead of stretching the dialog across the viewport.
| `InputService` | — | Text input dialog |
| `FileUploadService` | `showUploadDialog(title, message, mimeTypes?, fileExtensions?, messages?)` | File upload dialog |
| `ProgressWindowService` | `showDeterminateProgress()` | Progress bar with percentage |
| | `showIndeterminateProgress()` | Spinning loader |
| `NotificationDisplayService` | `showSuccess()`, `showError()`, `showWarning()`, `showInfo()` | Toast notifications |
| `EntitySelectDialogService` | — | Entity selection modal |
| `SaveAsDialogService` | — | Save-as dialog with path navigation |
| `ImportStrategyDialogService` | `showImportStrategyDialog(title?, message?, messages?)` | Import strategy selection |
| `MessageDetailsDialogService` | — | Detailed message/error display |

Texts of the upload and import strategy dialogs: `UploadFileDialogMessages` (`cancel`, `upload`,
`fileTypeNotSupported`) and `ImportStrategyDialogMessages` (`selectStrategy`, `insertOnly`,
`insertOnlyDescription`, `upsert`, `upsertDescription`, `cancel`, `import`), all optional with English
defaults (`DEFAULT_UPLOAD_FILE_DIALOG_MESSAGES`, `DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES`). Pass them per call
(last argument) or set the service's `defaultMessages`; a missing or empty member keeps the English default.

Toast stacking is configurable with `NOTIFICATION_DISPLAY_OPTIONS`: identical visible toasts (same
type, text and details) are never stacked twice (`dedupe`, default on); `errorHideAfter` /
`warningHideAfter` (ms, default 0 = until interaction or navigation) auto-hide non-critical errors
and warnings — a caller passing `hideAfter: 0` still gets a sticky one, and `stickyWithDetails`
keeps every error/warning that has details; a timed toast pauses while hovered or focused;
`maxVisible` (default 0 = unlimited) hides the oldest toast of the lowest severity, so an error or
warning is never dropped for a success or info.

```typescript
{ provide: NOTIFICATION_DISPLAY_OPTIONS, useValue: { errorHideAfter: 10000, warningHideAfter: 8000, stickyWithDetails: true, maxVisible: 3 } }
```

See [Progress Window Usage](src/lib/progress-window/USAGE.md) for progress dialog examples.

## Data Sources

Base classes for data binding with `ListViewComponent`:

| Class | Description |
|-------|-------------|
| `DataSourceBase` | Abstract base with pagination, filtering, sorting |
| `DataSourceTyped<T>` | Generic typed data source |
| `HierarchyDataSourceBase` | Base for tree/hierarchical data |
| `HierarchyDataSource` | Implementation for tree structures |

## Guards & Directives

### Unsaved Changes Protection

Two-level protection against accidental data loss:

| Component | Protects Against |
|-----------|-----------------|
| `UnsavedChangesDirective` | Browser back/refresh/close (beforeunload) |
| `UnsavedChangesGuard` | In-app navigation (Angular Router canDeactivate) |
| `HasUnsavedChanges` | Interface for components to implement |
| `InAppHistoryService` | Back/Cancel leaving the app on a directly opened page (`back(fallback)`) |

See [Unsaved Changes Guard Documentation](docs/unsaved-changes-guard.md) for implementation guide.

### MmListViewDataBindingDirective

Data binding directive for `ListViewComponent`, managing data source and pagination.

## Pipes

| Pipe | Usage | Example |
|------|-------|---------|
| `PascalCasePipe` | `{{ value \| pascalCase }}` | `"my_field"` → `"MyField"` |
| `BytesToSizePipe` | `{{ value \| bytesToSize }}` | `1048576` → `"1.0 MB"` |

The entry point `@meshmakers/shared-ui/assistant` (needs `marked`) adds two markdown pipes for `[innerHTML]` bindings:

| Pipe | For | Renders |
|------|-----|---------|
| `AssistantMarkdownPipe` (`assistantMarkdown`) | answers of the Studio assistant | GFM; raw HTML as text, images as their alt text, http(s)/mailto/relative links only |
| `TranscriptMarkdownPipe` (`transcriptMarkdown`) | content another party may have written (session transcripts, tool results) | bold, italic, inline code, code blocks, line breaks, headings (as `h4`-`h6`), ordered and unordered lists (task boxes as text) and tables (no alignment attribute); links of every kind, images, raw HTML, quotes, rules and strike-through stay as their source text, also inside a heading, list item or table cell, so nothing is clickable and the browser fetches nothing; fenced code blocks of ts/js, json, yaml, bash, csharp, html/xml and scss/css are highlighted (only `<span class="tk-…">`, text unchanged) |
| `TranscriptMarkdownComponent` (`<mm-transcript-markdown [markdown] [copyLabel] [copiedLabel]>`) | the same content, read in a page (Studio session conversation, AB#11206) | the `transcriptMarkdown` subset plus a copy button on every code block (icon, tooltip, "Copied" feedback, keyboard reachable) that copies the raw code; sizes in `em`, colours from theme tokens |

## Models

| Model | Description |
|-------|-------------|
| `FetchResult` / `FetchResultTyped<T>` | Paginated query result wrapper |
| `TableColumn` / `ColumnDefinition` | Column definitions for ListViewComponent |
| `StatusIconMapping` / `StatusFieldConfig` | Status icon configuration |
| `ProgressValue` | Progress status text + percentage |
| `TimeRange` / `TimeRangeISO` / `TimeRangeSelection` | Time range types |
| `CronBuilderConfig` / `CronSchedule` / `CronFields` | Cron builder types |
| `ImportStrategyDto` | Import configuration |
| `NodeDroppedEvent` | Tree drag-drop event data |
| `ConfirmationWindowData` / `ConfirmationWindowResult` | Dialog configuration |

## Dependencies

- **Angular 21** with standalone components and signals
- **Kendo UI Angular 21** (Grid, Buttons, Dialog, Dropdowns, Inputs, Indicators, Layout, Notifications, TreeView)
- **@meshmakers/shared-services** (sibling library)

## Detailed Documentation

- [Actions](docs/actions.md) — `mm-row-actions`, `mm-action-button`, `MmAction`, canonical icons
- [OctoBot](docs/octobot.md) — `mm-octobot`, `mm-empty-state`, assets, placement rules
- [Time Range Picker](docs/time-range-picker.md) — Full API reference, configuration, examples
- [Unsaved Changes Guard](docs/unsaved-changes-guard.md) — Implementation guide with checklists
- [Progress Window Usage](src/lib/progress-window/USAGE.md) — Progress dialog examples, migration from Angular Material

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, CLAUDE.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests
