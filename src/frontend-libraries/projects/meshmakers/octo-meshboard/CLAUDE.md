# octo-meshboard Library Guidelines

## Overview

The `@meshmakers/octo-meshboard` library provides a configurable dashboard (MeshBoard) system for OctoMesh applications. It includes widget components, state management, grid layout, variable system, and persistence services. The library requires the `System.UI` Construction Kit model (>= 1.0.1) to be installed in the tenant.

## Build Commands

```bash
# From frontend-libraries directory
npm run build:octo-meshboard

# Run tests
npm run test:octo-meshboard

# Run lint
npm run lint:octo-meshboard
```

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, CLAUDE.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests

## Project Structure

```
src/lib/
├── components/               # Shared components (VariablesEditor, EntitySelectorEditor, EntitySelectorToolbar, FormulaField, ValueLabelsEditor)
├── containers/               # Main container components
│   └── meshboard-view/       # MeshBoard view component
├── dialogs/                  # Dialog components
│   ├── add-widget-dialog/    # Add widget selection
│   ├── edit-widget-dialog/   # Edit widget properties
│   ├── meshboard-manager-dialog/   # MeshBoard selection/management
│   └── meshboard-settings-dialog/  # MeshBoard settings
├── graphQL/                  # GraphQL queries and mutations
├── models/                   # TypeScript interfaces
├── services/                 # Angular services
├── utils/                    # Pure utility functions
└── widgets/                  # Widget components
    ├── bar-chart-widget/
    ├── entity-associations-widget/
    ├── entity-card-widget/
    ├── gauge-widget/
    ├── kpi-widget/
    ├── markdown-widget/      # Static markdown content display
    ├── pie-chart-widget/
    ├── process-widget/       # Process designer (see parent CLAUDE.md)
    ├── service-health-widget/
    ├── status-indicator-widget/
    └── table-widget/
```

---

## Compact Layout (responsive tiers, AB#4353)

The Kendo TileLayout renders its configured column count at any container width — on a
390px phone a 6-column board yields ~42px columns. `MeshBoardViewComponent` therefore
applies a **presentation-side** remap driven by its own width (ResizeObserver):

| Container width | Tier | Rendering |
|---|---|---|
| ≥ 1100px | `none` | Configured columns, persisted col/row anchors, editing enabled |
| 700–1099px | `tablet` | `min(columns, 3)` columns, anchors dropped (CSS grid auto-flow `row` in reading order), colSpan scaled proportionally (`scaleColSpan`: span 2 of 6 → 1 of 3, min 1), so a KPI row stays side by side; widgets starting in one row that would no longer fit share the columns by largest remainder (3 + 3 of 6 → 2 + 1 of 3) |
| < 700px | `phone` | Single column, widgets stacked in reading order (sorted by row, then col); content-sized widgets grow their tile (below) |

**Content-sized tiles on the phone tier (AB#5558).** Rows have a fixed height, so a list whose
items stack on a phone (the cockpit "Needs attention" cards) was clipped. Content-sized widgets
(`attentionList`, `recentItems`, via `cockpit/widgets/content-height.ts`
`reportCockpitContentHeight`) report the natural height of an unconstrained content wrapper
(`MeshBoardStateService.setWidgetContentHeight`, cleared on board switch); on the phone tier
`placeWidgetsForTier(…, contentSizing)` raises their `rowSpan` to
`rowSpanForContent(height, rowHeight, gap, rowSpan)` (content + `TILE_CHROME_HEIGHT` 64 px, at most
`MAX_CONTENT_ROWS` 8 — beyond that the widget scrolls). Other tiers keep the configured spans.
Measure only content whose height does not depend on the tile height, or the tile grows forever.

The persisted board config is **never modified** — the remap lives in
`utils/compact-layout.ts` (`compactTierForWidth` / `columnsForTier` / `placeWidgetsForTier`,
pure and unit-tested) and feeds the `displayColumns` / `displayGridWidgets` computed signals.
Edit mode (drag/resize/reorder) is only offered in the `none` tier (`canEditLayout`), because
dragging against remapped positions would corrupt the stored anchors.

**Tile order and keyboard focus.** Tab follows DOM order, so outside edit mode
`displayGridWidgets` renders the `none` tier in reading order too (`inReadingOrder`: row, then col; the
compact tiers already sort); the stored widget order and anchors stay untouched. Edit mode keeps the
stored order, because `onReorder` maps Kendo's `event.oldIndex` and `syncAllWidgetPositionsFromTileLayout`
maps the tile items by index onto `gridWidgets()` (it writes positions to the state only while edit mode is on: a
read-back whose 0 ms timer fires after edit mode ended would see the tiles in reading order; the `order` reset and the
whole-line rounding of the Kendo items below run in both modes). Each tile binds `[order]="$index"`: Kendo sets an
item's `order` only once (`setItemsOrder` skips items that have one), so without the binding a drag after
the board was first shown in view mode would report the reading-order index and move the wrong widget.
Kendo also renumbers the `order` of the tiles after every drop, and the binding does not undo that (`$index` did not
change), so the deferred read-back (`syncAllWidgetPositionsFromTileLayout`) gives every tile its index as `order` again;
without it the second drag of an edit session moves the widget at the dragged tile's old index. A drop keeps the dropped
tile on its cell and moves every tile it overlaps to the first free cell (`MeshBoardGridService.resolveOverlapsAround`,
applied to the drop and again to the read-back); of tiles that already overlapped each other before the drop (a board
saved with overlaps) the later one moves too; every other tile stays, and the moving tiles only take cells no staying
tile holds. A resize does not resolve overlaps.
Kendo reports a fractional row for a drop below the last rendered row (it caps the row at the layout height divided by
the row height); the drop and the read-back round every column and row up to a whole grid line (`toGridLine`,
`services/meshboard-grid.service.ts`) and the read-back writes it back to the Kendo item, so the stored, the shown and
the reloaded positions are the same.
Keyboard focus: `kendo-tilelayout-item.k-tilelayout-item:focus-visible` draws a 2px
`--kendo-color-primary` outline (offset -2px, drawn inside the tile, so the grid's `overflow: auto` does not
clip it at the edges in plain chrome or with banners; Kendo's own focus shadow loses to the card shadow and is
barely visible on dark themes); a mouse click does not match `:focus-visible`. Specs:
`containers/meshboard-view/meshboard-view.tile-order.spec.ts`, `containers/meshboard-view/meshboard-view.tile-drag.spec.ts`
(drags through Kendo's own press / drag / release: consecutive drags, drop on an occupied cell and back, stored = shown
positions and a reload of the saved board).

---

## Core Services

### MeshBoardStateService

Central state management service using Angular signals.

```typescript
import { MeshBoardStateService } from '@meshmakers/octo-meshboard';

@Component({...})
export class MyComponent {
  private readonly stateService = inject(MeshBoardStateService);

  // Reactive signals
  readonly config = this.stateService.meshBoardConfig;
  readonly widgets = this.stateService.widgets;
  readonly isLoading = this.stateService.isLoading;
  readonly isModelAvailable = this.stateService.isModelAvailable;

  async ngOnInit() {
    // Load initial MeshBoard from backend
    await this.stateService.loadInitialMeshBoard();
  }
}
```

**Public Signals:**

| Signal | Type | Description |
|--------|------|-------------|
| `meshBoardConfig` | `Signal<MeshBoardConfig>` | Current MeshBoard configuration |
| `widgets` | `Signal<AnyWidgetConfig[]>` | Widget configurations |
| `persistedMeshBoardId` | `Signal<string \| null>` | ID of loaded MeshBoard |
| `availableMeshBoards` | `Signal<PersistedMeshBoard[]>` | Available MeshBoards |
| `isLoading` | `Signal<boolean>` | Loading state |
| `isModelAvailable` | `Signal<boolean \| null>` | System.UI model availability |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `loadInitialMeshBoard(options?)` | `Promise<AnyWidgetConfig[]>` | Load first available MeshBoard. Only the latest call writes the board list; with no boards it does not clear a switch that started meanwhile (AB#10519) |
| `switchToMeshBoard(rtId, options?)` | `Promise<AnyWidgetConfig[]>` | Switch to specific MeshBoard. Only the latest call applies its board: a call another switch overtook applies nothing (AB#10519) |
| `switchToMeshBoardByWellKnownName(name, options?)` | `Promise<AnyWidgetConfig[] \| null>` | Switch to the board with that well-known name (`null`: none) |
| `createNewMeshBoard(name, description?)` | `Promise<string>` | Create new MeshBoard |
| `deleteMeshBoard(rtId)` | `Promise<void>` | Delete MeshBoard |
| `addWidget(widget)` | `void` | Add widget to current MeshBoard |
| `updateWidget(id, changes)` | `void` | Update widget configuration |
| `removeWidget(id)` | `void` | Remove widget |
| `getVariables()` | `MeshBoardVariable[]` | Get all variables: config variables plus runtime widget variables (config wins on a name clash) |
| `setVariableValue(name, value)` | `void` | Set variable value (config variables only) |
| `setWidgetVariable(widgetId, name, value)` | `void` | Publish a widget's value as runtime variable (source `widget`, not persisted; no-op when unchanged) |
| `clearWidgetVariable(widgetId)` | `void` | Remove the runtime variable published by a widget |
| `getEntitySelectors()` | `EntitySelectorConfig[]` | Get configured entity selectors |
| `getEntitySelector(selectorId)` | `EntitySelectorConfig \| undefined` | Get specific selector |
| `updateEntitySelectorSelection(selectorId, rtId, displayName?)` | `void` | Update selector selection |
| `setEntitySelectorVariables(selectorId, values[])` | `void` | Set variables from entity selection |
| `clearEntitySelectorVariables(selectorId)` | `void` | Clear variables for a selector |
| `resolveCurrentTimeRange()` | `TimeRange \| null` | Resolve active time filter to `{from, to}` |
| `resolveStreamDataTimeArgs(ignoreTimeFilter?, timeShift?)` | `{from, to} \| undefined` | Bind time filter to SD `streamDataArgs`; `undefined` when no filter or opted out (a `timeShift` is then ignored); with a valid `timeShift` the window of `resolveShiftedTimeRange` (AB#9094) |
| `resolveShiftedTimeRange(timeShift?)` | `TimeRange \| null` | The active time filter moved by a calendar time shift (AB#9094, see *Time shift*); without a valid shift exactly `resolveCurrentTimeRange()` |
| `resolveShiftedPeriod(timeShift?)` | `{ range, selection } \| null` | The shifted window plus the shifted calendar selection it came from (`null` selection for a relative, custom or host range); `null` without a valid shift or time filter. Feeds the widget caption (AB#9095) |
| `resolveStreamDataComparisonTimeArgs(ignoreTimeFilter, timeShift)` | `{ current, shifted } \| undefined` | Current board window and shifted window from one clock reading (AB#9245, KPI change line); `undefined` when ignored, without a valid shift or without a time filter |
| `setHostTimeRange(state \| null, owner?)` / `clearHostTimeRange(owner)` / `hostTimeRange` | `void` / `void` / `Signal<HostTimeRangeState \| null>` | Period of the embedding host (`mm-meshboard-view [timeRange]`, AB#7582): transient, never persisted, owner-aware clearing (root service shared by views); while set and the filter is enabled `resolveCurrentTimeRange()` returns its exact instants |
| `viewerTimeSelection` / `setViewerTimeSelection(selection \| null)` | `Signal<TimeRangeSelection \| null>` / `void` | The range the viewer last chose on any board of the app (AB#9737): set by the view on a picker change, a reset to default and the `tf_*` link the view was opened with (not on the picker's start emission when the board had no active selection, not on the `tf_*` the view itself wrote before an in-view board switch; every initialization clears the view's previous URL selection); a board opened later starts with it (after host period and `tf_*`, before its stored/default selection, only when its picker offers the type). The signal itself is transient and kept across board switches; applied to a board it becomes `timeFilter.selection`, which an edit-mode save stores like a pick |
| `isStreamDataBlockedByHostTimeRange(ignoreTimeFilter?)` | `boolean` | True while an invalid host period blocks a stream-data query bound to the time filter (AB#7582); `resolveStreamDataScope(id, family, ignoreTimeFilter)` then returns `empty`/`invalidTimeRange`; the process binding and the widget-group repeater check it directly |
| `setEntitySelectorScopePending(selectorId)` | `void` | Mark a selector's scope as resolving (AB#7721) |
| `setEntitySelectorRtIds(selectorId, rtIds)` | `void` | Store the resolved source rtIds (transient); `[]` = resolved EMPTY scope |
| `setEntitySelectorScopeFailed(selectorId)` | `void` | Mark a selector's scope resolution as failed (AB#7721) |
| `clearEntitySelectorRtIds(selectorId)` | `void` | Clear the scope state (no pick → persisted scope) |
| `resolveStreamDataScope(entitySelectorId?, family?, ignoreTimeFilter?)` | `StreamDataScope` | Widget entry point: AB#7582 host gate first (stream data only, `empty`/`invalidTimeRange`; pass the widget's `ignoreTimeFilter`), then `resolveEntitySelectorScope` — see *Scope resolution contract* |
| `resolveEntitySelectorScope(entitySelectorId?)` | `StreamDataScope` | Selector part only: `unscoped` / `pending` / `scoped` / `empty` for runtime and stream-data queries alike (AB#7721, AB#7725) |
| `resolveStreamDataRtIds(entitySelectorId?)` | `string[] \| undefined` | Source rtIds of a `scoped` scope, else `undefined` — check `resolveStreamDataScope` first |

`options` is `MeshBoardLoadOptions` (`{ signal?: AbortSignal }`, AB#10519): once the signal is aborted the load
writes nothing into the root-provided state and resolves with no widgets. `MeshBoardViewComponent` passes a
signal it aborts in `ngOnDestroy`, so a view a host destroyed while its board loaded (a fast board switch on a
Home tab) never switches the board of the view that followed it.

### MeshBoardGridService

Grid layout and collision detection service.

```typescript
import { MeshBoardGridService } from '@meshmakers/octo-meshboard';

@Component({...})
export class MyComponent {
  private readonly gridService = inject(MeshBoardGridService);

  onWidgetDrop(widget: AnyWidgetConfig, targetCol: number, targetRow: number) {
    const wouldOverlap = this.gridService.wouldCauseOverlap(
      this.widgets,
      widget.id,
      targetCol,
      targetRow,
      widget.colSpan,
      widget.rowSpan
    );

    if (!wouldOverlap) {
      // Safe to move
    }
  }
}
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `wouldCauseOverlap(widgets, id, col, row, colSpan, rowSpan)` | `boolean` | Check if position causes overlap |
| `findAvailablePosition(widgets, columns, colSpan, rowSpan)` | `{col, row}` | Find next free position |
| `resolveOverlaps(widgets, columns)` | `AnyWidgetConfig[]` | Moves overlapping widgets in place and returns the moved ones. Of widgets on top of each other the later one in the array moves; every widget that overlaps no earlier staying widget keeps its position, and the moving widgets only take cells no staying widget holds (a board saved with overlaps opens with its other tiles where they were stored; `switchToMeshBoard` calls it on every load). It decides by cells, not by id, so two widgets with the same id on one cell do not both stay. Before that it brings every widget into the grid: column count 1..`MAX_GRID_COLUMNS` (12, the settings dialog's limit), column span 1..columns, row span 1..`MAX_GRID_ROWS` (100, the rows the free-cell search looks at), row 1..`MAX_WIDGET_ROW` (1,000,000, far below where a double stops counting), column so that the widget ends inside the grid, so a stored impossible size cannot hang the load. A widget whose column, column span or row this changes (also a board opened with fewer columns than it was saved with) moves too: it keeps its changed position only when no staying widget holds those cells, else it takes the first free position, and it is in the returned list; a widget whose row span only shrinks stays |
| `resolveOverlapsAround(widgets, fixedId, columns)` | `AnyWidgetConfig[]` | Copy of the widgets in the same order: `fixedId` is brought into the grid first (a drop reported past the last column its span fits) and keeps that position, every widget it overlaps (and the later of two widgets already on top of each other) moves to the first free position, the others stay |
| `getOccupiedCells(widget)` | `GridCell[]` | Get cells occupied by widget |

### MeshBoardVariableService

Variable parsing and resolution service.

```typescript
import { MeshBoardVariableService } from '@meshmakers/octo-meshboard';

const variables: MeshBoardVariable[] = [
  { name: 'customerId', type: 'string', source: 'static', value: 'C-001' }
];

// Resolve variable references in strings
const resolved = service.resolveVariables('Customer: $customerId', variables);
// Result: "Customer: C-001"

// Also supports ${name} syntax
const resolved2 = service.resolveVariables('ID: ${customerId}', variables);
// Result: "ID: C-001"
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `resolveVariables(text, variables)` | `string` | Replace variable references |
| `parseVariables(text)` | `string[]` | Extract variable names from text |
| `isValidVariableName(name)` | `boolean` | Check if name is valid (`[a-zA-Z_][a-zA-Z0-9_]*`) |
| `convertToFieldFilterDto(filters, variables)` | `FieldFilterDto[]` | Convert filters with variable resolution |
| `mapAttributeTypeToVariableType(attrType)` | `MeshBoardVariableType` | Map CK attribute type to variable type |
| `attributePathToVariableName(path)` | `string` | Convert attribute path to camelCase variable name |

### MeshBoardDataService

Data fetching service for widgets.

```typescript
import { MeshBoardDataService } from '@meshmakers/octo-meshboard';

@Component({...})
export class MyWidget {
  private readonly dataService = inject(MeshBoardDataService);

  async loadData() {
    // Fetch runtime entity
    const entity = await firstValueFrom(
      this.dataService.fetchRuntimeEntity({
        type: 'runtimeEntity',
        ckTypeId: 'OctoSdk/Customer',
        rtId: 'customer-123'
      })
    );

    // Fetch aggregations (e.g., for KPI widgets)
    const aggregations = await this.dataService.fetchAggregations([
      { id: 'totalCount', ckTypeId: 'OctoSdk/Customer', aggregation: 'count' }
    ]);
    const count = aggregations.get('totalCount');
  }
}
```

### WidgetRegistryService

Widget type registration and factory service.

```typescript
import { WidgetRegistryService, WidgetRegistration } from '@meshmakers/octo-meshboard';

// Register a custom widget type
const registration: WidgetRegistration<MyWidgetConfig, MyConfigResult> = {
  type: 'myWidget',
  label: 'My Custom Widget',
  component: MyWidgetComponent,
  configDialogComponent: MyWidgetConfigDialogComponent,
  defaultSize: { colSpan: 2, rowSpan: 2 },
  supportedDataSources: ['runtimeEntity', 'static'],
  createDefaultConfig: (base) => ({ ...base, type: 'myWidget', /* ... */ }),
  toPersistedConfig: (widget) => ({ /* ... */ }),
  fromPersistedConfig: (data, base) => ({ /* ... */ })
};

service.registerWidget(registration);

// Create widget instance
const widget = service.createWidget('myWidget', {
  id: 'w-1',
  title: 'My Widget',
  col: 1, row: 1, colSpan: 2, rowSpan: 2
});
```

---

## Data Source Types

Widgets support multiple data source types:

```typescript
type DataSourceType =
  | 'runtimeEntity'      // Single entity by rtId
  | 'persistentQuery'    // Execute saved query
  | 'aggregation'        // Count/sum/avg queries
  | 'serviceCall'        // Health checks
  | 'constructionKitQuery' // CK data (models, types)
  | 'static';            // Static data for testing
```

### RuntimeEntityDataSource

```typescript
interface RuntimeEntityDataSource {
  type: 'runtimeEntity';
  ckTypeId?: string;      // CK type of entity
  rtId?: string;          // Runtime ID of entity
  attributePaths?: string[];
  includeAssociations?: boolean;
}
```

### PersistentQueryDataSource

```typescript
interface PersistentQueryDataSource {
  type: 'persistentQuery';
  queryRtId: string;          // rtId of the persistent query
  queryName?: string;         // Display name
  queryFamily?: QueryFamily;  // 'runtime' | 'streamData' (derived when absent)
  ignoreTimeFilter?: boolean; // SD opt-out of the MeshBoard time-filter binding
  timeShift?: MeshBoardTimeShift; // SD calendar shift of the time filter (AB#9094) — see *Time shift*
  entitySelectorId?: string;  // Asset-scope binding (runtime + stream-data, AB#7725) — see below
}
```

#### Time shift (`timeShift`, AB#9094)

`MeshBoardTimeShift = { by: 'period' | 'year'; count: number }` (Grafana's per-panel time shift,
Power BI `SAMEPERIODLASTYEAR` / `DATEADD`). Resolved only by
`MeshBoardStateService.resolveShiftedTimeRange`, which `resolveStreamDataTimeArgs(ignoreTimeFilter, timeShift)`
calls; widgets pass their source's `timeShift` and do no date arithmetic. Pure helpers in
`utils/time-shift.ts` (`normalizeTimeShift`, `shiftCalendarSelection`, `shiftRange`, `shiftWholeDayRange`).

| Board range | `by: 'period'` | `by: 'year'` |
|---|---|---|
| year / quarter / month / day selection | the selection's calendar fields move by `count` periods, then `TimeRangeUtils.getTimeRangeFromSelection` resolves it in the board's zone (October 2026 → September 2026, Q1 2026 → Q4 2025, 2026-03-30 → 2026-03-29; hour limits of a day stay) | the year moves by `count`; a day 29 February becomes 28 February |
| relative, custom, host period (AB#7582) | a custom range of whole days (no `showTime`) moves back by its number of calendar days in the board's zone, also across a DST change, so its bounds stay local midnights (`shiftWholeDayRange`; 30.03-06.04.2026 → 22.03-29.03.2026); a relative range, a custom range with `showTime` and a host period move both bounds back by their exact length (`shiftRange`) | both bounds move by calendar years at the same wall-clock time in the board's zone (`getZonedDateParts` + `TimeRangeUtils.getDayRange`); a 29 February start lands on 28 February, a 29 February (exclusive) end on 1 March unless the start is on that 29 February too (then both 28 February), so a window never becomes empty, reversed or a day longer (28.02.2024 → 28.02.2023); an end that still does not lie after the start (a range inside a repeated DST hour) becomes the start plus the range's length |

- A `count` that is not a negative integer, a missing or unknown `by` = no shift (`normalizeTimeShift`); the
  registrations drop it on load and never write it (`timeShiftConfig`), so boards without a shift encode byte-identically.
- `ignoreTimeFilter: true` ignores the shift; runtime queries ignore it (the executor sends no `arg`). The host gate
  (`isStreamDataBlockedByHostTimeRange`) is unchanged, so an invalid host period blocks a shifted widget like any other.
- The resolution-aware line chart passes the shifted window to `resolveSeriesQuery` with the unchanged zone,
  aggregation and point count; archive/rollup selection runs on it through the same code path. A fixed bucket size
  (AB#8046) snaps the shifted window; every source, the bucket count (`limit`) and the multi-source time grid follow the primary
  query's shift. The heatmap's own `timeWindow` (AB#7956) wins over the board filter and the shift.
- Also on `PersistentQueryCellSource` (stats grid, summary card; stored verbatim with the cell) and on
  `ProcessWidgetBinding` (`parsePersistedProcessBindings` / `toPersistedProcessBindings` keep only a valid shift).
- **Editor (AB#9095):** `mm-sd-time-shift-editor` (`components/sd-time-shift-editor/`, signal inputs `family`,
  `ignoreTimeFilter`, `model` `timeShift`) sits under `mm-sd-time-filter-toggle` in the KPI, line, bar, pie and table
  dialogs: "Compare with" None / Previous period / Same period last year (`kendoRadioButton` group in a fieldset, the
  library's precedent in the attention-list dialog) and "Periods back" 1–10 (`MAX_TIME_SHIFT_PERIODS`, Kendo numeric
  textbox) for the other two. Same visibility as the toggle (stream-data queries only). With "Ignore MeshBoard time
  filter" it is disabled (legend, choices and "Periods back" label carry Kendo's `k-disabled` class, the same dimming Kendo
  applies to the label of a disabled form field) and its hint reads "The shift has no effect while the MeshBoard time filter is ignored."; the
  shift is kept and saved, but not applied. The dialogs read `initialTimeShift` (`getInitialConfig`) and return
  `timeShift` only for a stream-data query; `applyConfigResult` sets the key only for a shift, so "None" removes it.
  Gauge, heatmap, stats grid, summary card and process dialogs have no control: they still rebuild the data source on
  save and drop a seeded `timeShift` (proposal on AB#9095, not built).
- **KPI change to the current period (AB#9245):** `KpiWidgetConfig.showChange?: true` (absent when off; the
  registration writes and reads it only as `true`, the dialog returns it only with a valid shift on a stream-data
  query, `applyConfigResult` drops it otherwise). The editor offers it through `mm-sd-time-shift-editor`
  `[offerShowChange]="true" [(showChange)]` (KPI dialog only; shown with a shift, disabled like the shift while the time
  filter is ignored). The widget's `changeApplies` is `showChange` plus `hasTimeShiftCaption` (the caption's rule);
  then `loadPersistentQueryData` takes both windows from `resolveStreamDataComparisonTimeArgs(ignoreTimeFilter,
  timeShift)` (one `resolveCurrentTimeRange()` reading, the shifted window derived from it, so relative windows meet
  exactly) and sends the shifted query and a second one for the current window in parallel, same filters, scope,
  `queryMode` and `valueMultiplier` (`queryValue`). The second query goes out only for stream data: without a saved
  `queryFamily` the widget asks `QueryExecutorService.resolveFamily` once, before either query, and passes that
  family to both (a load superseded during the lookup sends nothing; the entity-selector scope is read after the
  lookup, so a scope that turned pending meanwhile sends nothing either; an empty scope is checked before the lookup
  too and shows `-` without waiting for it). It runs with `silentErrors: true` (no
  toast) and is not awaited: the shifted value, the output variable and the end of the loading state come with the
  shifted query, the line when the current value arrives. The current value is `null` (en dash) when the result has
  no row for the KPI (aggregation: no supported row, a row without cells, or a row without the `queryValueField` cell,
  as the tile's first-cell fallback does not apply to the comparison when `queryValueField` is set; grouped: no row of `queryCategoryValue`, or that
  row without a `queryValueField` cell), where the shifted side
  keeps the 0 of the tile. A failure of the current-period query only drops the line (tile, value and
  output variable stay); a failure of the shifted query is the tile's error. `loadGeneration` (bumped by every
  `loadData` and `ngOnDestroy`, the line chart's AB#8994 pattern) lets a superseded load write nothing, also not
  its error, for persistent queries, runtime entities and runtime counts alike; `loadData` clears `_isLoading` right
  after the bump, so a tile switched to formula, static or "not
  configured" during a load does not keep its loading state. `formatChange`: change = current - shifted, rounded to the KPI decimals (automatic: 2
  for a fraction) before the sign; a change that rounds to zero is zero: no sign, % `0,0`, neutral, no arrow;
  otherwise % = change / |shifted| x 100, one decimal; sign `+`
  or U+2212; unit = `suffix`; `–` (U+2013) when the shifted value is 0, null or not numeric, or the current value
  is null or not numeric. Line `.kpi-change`
  with `▲`/`▼` by direction (`KpiChange.direction`) and class `change-good|bad|neutral` by `KpiChange.tone`
  (`--kendo-color-success|error|subtle`, no fallback colour) and, as last item of the line with `flex-basis: 100%` (so
  on its own row under the numbers, inheriting the tone colour), the word `.kpi-change-cue`
  (`changeCue`: `MeshBoardMessages.kpiChangeFavourable` / `kpiChangeUnfavourable`, default *Favourable* /
  *Unfavourable* (sentence case like the library's other captions), none for a neutral tone), so the meaning does not rest on colour alone: an increase is good unless
  `KpiWidgetConfig.increaseIsGood === false`. That field is stored only as `false` and only with `showChange`
  (registration, dialog result and `applyConfigResult` drop it otherwise); the editor shows *An increase is good /
  bad* (`[(increaseIsGood)]`, radio group in its own fieldset with the legend "An increase is", so a screen
  reader does not announce it under "Compare with") only while *Show change* is checked.
  Spec: `widgets/kpi-widget/kpi-widget.show-change.spec.ts` (values, colours, no base, every range type, host range,
  loading, empty scope, error of either query, no old line while a refresh runs, superseded loads, no current row,
  shifted value before the current answer, silent current query, legacy config without family, one clock reading,
  late runtime entity / count, line wraps), `widgets/kpi-widget/kpi-config-dialog.show-change.spec.ts` (option in the
  rendered dialog, save, reload, removal, unchanged boards, separate radio groups).
- **One shift per chart (Grafana's panel time shift):** the primary query's shift applies to every query series of a
  multi-source line or bar chart that uses the board time filter (a series with its own `ignoreTimeFilter` reads
  unfiltered and unshifted; `primaryTimeShift()` in the line chart, `fetchSourceRows` in the bar chart); a
  series' own `timeShift` is ignored, so no series can fall outside the fixed bucket grid. Overlaying two periods in
  one chart is not supported (AB#7951).
- **Caption (AB#9095):** `mm-time-shift-caption` (`components/time-shift-caption/`) renders under the widget title in
  the tile header of `MeshBoardViewComponent` (Grafana's panel-header time-shift hint), so it stays visible while the
  widget loads or shows its empty state. `resolveTimeShiftCaption(widget, state)` returns `null` (nothing rendered,
  the header looks as before) without a persistent query, for a runtime query, with `ignoreTimeFilter`, for a heatmap with
  its own `timeWindow`, without a valid shift or without an active time filter. A heatmap's own time window, like
  ignoreTimeFilter, takes precedence over the board filter and the shift. Texts from `utils/time-shift-caption.ts`: month `September 2026` (month name
  in the `MESHBOARD_LANGUAGE` locale, AB#9743; without a host language the English names of `TimeRangeUtils.generateMonthOptions()`), quarter `Q4 2025`, year `2025`, day and any other
  range `dd.MM.yyyy` (`formatBoardDate`, board zone, host locale or `de-AT`, inclusive last day: `03.11.2026 - 09.11.2026`); tooltip
  `<shift>: <first> - <last> (<zone>)` (`formatExactShiftedRange`: a bound not at local midnight adds `HH:mm`,
  an end at local midnight stays the last day; the caption keeps dates only) with `Previous period`, `Same period last year`, `N periods back`,
  `N years back` (`MeshBoardMessages.timeShift*`, AB#9743) and the IANA zone (`local` = the browser's, `utc` = `UTC`). It is a computed signal over the state
  service, so it follows a change of the board time filter. A chromeless tile keeps its header while a caption applies
  (`hasTimeShiftCaption`, class `chromeless-header` off) and its card-less look (class `chromeless-card`). Banner-zone widgets and widget-group children show no caption (no title in view mode); nor do
  stats-grid / summary-card cells and process bindings with a `timeShift` (the caption reads only `widget.dataSource`).
- Specs: `services/meshboard-state.service.time-shift.spec.ts` (AC windows in Europe/Vienna, DST, leap year,
  whole-day custom ranges by calendar days, relative / host / time-of-day ranges by exact length, composition), `widgets/time-shift.widgets.spec.ts` (every stream-data consumer, query series of the
  multi-source bar and line chart, fixed bucket size, resolution-aware line chart, runtime query unchanged), `registrations/default-widget-registrations.time-shift.spec.ts` (round trip);
  AB#9095: `widgets/time-shift.config-dialogs.spec.ts` (set, clear, ignore, runtime query through the five real dialogs
  and registrations), `components/sd-time-shift-editor/sd-time-shift-editor.component.spec.ts` (rendered control),
  `components/time-shift-caption/time-shift-caption.component.spec.ts` (caption texts per period type, tooltip, filter change,
  heatmap with own window), `widgets/kpi-widget/kpi-config-dialog.time-shift-render.spec.ts` (control in the rendered dialog,
  disabled with the time filter ignored), `containers/meshboard-view/meshboard-view.time-shift-caption.spec.ts` (caption in
  the rendered tile header, chromeless tile).

#### Asset-scope binding (`entitySelectorId`)

A persistent-query widget — runtime or stream-data — can be scoped to a picked
asset by naming an entity selector. The restriction always runs on the server,
never by filtering a full result on the client:

| Query family | How the resolved rtIds restrict the query |
|---|---|
| Stream data (simple, aggregation, grouping, downsampling) | `streamDataArgs.rtIds` → backend `StreamDataArguments.rtIds` override (replaces the persisted RtIds) |
| Runtime (SimpleRtQuery, AggregationRtQuery, GroupingAggregationRtQuery, AB#7725) | field filter `rtId IN (rtIds)` (`FieldFilterOperatorsDto.InDto`), AND-combined with the widget's filters and the saved query's own filters; the backend applies all of them in the database query before aggregating, so grouping/aggregation results cover the scoped entities only |

Widgets pass the scope as `QueryExecutionOptions.scopeRtIds`; `QueryExecutorService`
picks the mechanism per family after it knows the family (also for a legacy config
without `queryFamily`, which it looks up once). `QueryExecutorService.withRtIdScope`
builds the runtime filter list. For stream data an explicit `streamDataArgs.rtIds`
wins over `scopeRtIds` (both carry the same scope in the built-in widgets).

Stream data in detail: Stream-data archives are keyed by their **source rtIds**, not by a
parent column — so a field-filter on `$mp_rtId` can't scope an archive query.
Instead the widget passes those source rtIds as the query's
`streamDataArgs.rtIds`, which the backend `StreamDataArguments.rtIds` override
applies in place of the persisted RtIds.

Resolution flow:
1. The selector resolves its picked entity to source rtIds when the selection
   changes — either the selector's `childScope` (one hop, e.g. a parent → its
   child device rtIds, or a multi-hop `path`, AB#7723) or, with no childScope,
   the picked entity's own rtId. The
   view marks the scope `pending` first and stores the result via
   `MeshBoardStateService.setEntitySelectorRtIds` (or `setEntitySelectorScopeFailed`).
2. Each widget first asks `resolveStreamDataScope(entitySelectorId, queryFamily, ignoreTimeFilter)`
   (AB#7582 host gate for stream data, then `resolveEntitySelectorScope`) and then,
   for a `scoped` scope, passes the rtIds as `scopeRtIds` (and, for stream data,
   merges `resolveStreamDataRtIds(entitySelectorId)` into `streamDataArgs`
   alongside the time range).

#### Scope resolution contract (AB#7721)

Per selector the state service keeps one transient `EntitySelectorScopeState`
(`utils/stream-data-scope.ts`), cleared on every board switch:

| State | Set by the view | `resolveStreamDataScope` | Bound widget |
|---|---|---|---|
| none | no pick (no route/URL pick, no `defaultRtId`), or pick cleared | `unscoped` | queries with the **persisted** scope (unchanged) |
| `pending` | a pick starts resolving; every initial pick is primed right after a board loads, before change detection renders the widgets | `pending` | shows its **loading** state, sends **no query** |
| `resolved`, ≥1 rtId | resolution done | `scoped` | queries with `streamDataArgs.rtIds` (unchanged) |
| `resolved`, 0 rtIds | the pick has nothing in scope | `empty` / `noTargets` | shows its **no-data** state, sends **no query** |
| `failed` | association fetch threw, or the picked entity was not found | `empty` / `failed` | as above; the view shows one notice per selector (*Could not resolve the scope of "<label>"*, `MeshBoardMessages.scopeResolutionFailed`) and logs the error once |
| `needsPick` (AB#7916) | a dependent selector (or a follower of one without own pick) has no pick while its leader has one | `empty` / `noPick` | no data, no query; the view shows *Pick a <label> to see this data.* (`MeshBoardMessages.scopePickRequired`) — see *Dependent selectors* |

Rules:
- **Never fall back to the persisted scope for `pending` or `empty`.** The persisted
  scope is usually the whole archive; a pick without e.g. a matching child would
  otherwise show rows of other entities.
- The contract is the same for runtime queries (AB#7725): a bound runtime widget is
  pending / empty / scoped exactly like a stream-data widget, independent of
  `queryFamily` (also when it is missing on a legacy config). Before AB#7725 runtime
  queries ignored the binding.
- Widgets reload only when their config reference changes, so the view calls
  `triggerRefresh()` after the initial picks resolved and after every pick change.
  A pending widget therefore never needs its own subscription. A widget that
  (re)loads while the scope is pending (initial load, auto-refresh, time-filter
  change) shows loading; on a pick change the previous content stays until the
  refresh that follows the resolution — no query is sent in between.
- Each pick resolution carries a per-selector sequence number; a slower resolution
  of an earlier pick never overwrites the scope of a newer pick.
- No-data rendering per widget: KPI / gauge show `-` (no output variable is published);
  line / bar / pie / heatmap render the empty chart (`emptyQueryExecutionResult`); the
  table lists no rows (pending: the fetch observable never emits, so the list stays
  loading until the refresh cancels it); stats grid / summary card show `-` per cell
  and send no query while the cell's scope is pending or empty (pending: the whole widget stays loading); the process binding gets no rows (pending: `BoundDataResult.pending`; the widget stays loading only while every binding is pending, AB#8023).
- A custom widget that reads `resolveStreamDataRtIds` must check
  `resolveStreamDataScope` first — `undefined` from `resolveStreamDataRtIds` is not
  "query unscoped" for a pending or empty scope.

Configured per widget via the "Scope to entity selector" dropdown
(`mm-entity-selector-scope-picker`) in the config dialogs of table, bar chart,
pie chart, KPI, gauge, line chart, heatmap, process and the per-cell editor of
stats grid / summary card. It is shown as soon as a query of either family is
selected (until AB#7725 only for stream-data queries); the time-filter toggle
stays stream-data only. The binding is persisted as `entitySelectorId` in the
widget config for both families and omitted when unset, so unbound widgets
encode byte-identically.

#### Integral (kWh) columns in widget config dialogs (AB#7921, AB#7975, AB#7985)

A stream-data query with an `Integral` (or TimeWeightedAverage / StateDuration) column over a raw
archive only runs with from/to. Config dialogs therefore never list stream-data columns with a bare
`executeStreamData(rtId, { first: 1 })`; they call
`QueryExecutorService.fetchStreamDataColumns(rtId, columnProbeWindow(stateService.resolveStreamDataTimeArgs()), options?)`
(`utils/column-probe-window.ts`: the board window, else the last 24 hours). The executor tries the
query's own window first and retries with the probe window when that fails or returns no columns.

- The first attempt is sent with `silentErrors: true` (`OCTO_SILENT_ERRORS` context): its refusal is
  expected and must not toast (AB#7985). Only the retry's error reaches `OctoErrorLink`.
- Used by the KPI, gauge, table (`{ forceRefresh: true }`), bar, pie, line, heatmap and widget-group
  dialogs. The gauge and KPI dialogs load the category values of a grouped query with
  `executeWithProbeWindow(family, rtId, { first: 100 }, window)` — the same rule for any picker query
  (runtime queries run once, unchanged). Spec: `widgets/widget-config-dialogs.integral-columns.spec.ts` (every dialog against the real
  executor: board window, 24 h fallback, no toast for the probe).
- A null cell is "no data", never 0: KPI / gauge `-`, bar chart no bar, pie chart no slice, line chart
  no point (not 0), heatmap skips the row (count ignores the value). A real 0 stays 0; a missing cell keeps 0.
  Spec: `widgets/integral-empty-window.widgets.spec.ts`.

### AggregationDataSource

```typescript
interface AggregationDataSource {
  type: 'aggregation';
  queries: AggregationQuery[];
}

interface AggregationQuery {
  id: string;                     // Reference ID
  ckTypeId: string;               // Type to aggregate
  aggregation: 'count' | 'sum' | 'avg' | 'min' | 'max';
  attribute?: string;             // For sum/avg/min/max
  filters?: WidgetFilterConfig[]; // Optional filters
}
```

---

## Widget Types

### Built-in Widgets

| Type | Description | Data Sources |
|------|-------------|--------------|
| `kpi` | Single numeric value with optional trend. A `static` data source with `data` (widget-group children) reads `valueAttribute` from that entity data; without `data` the KPI shows `staticValue`. Optional `decimalPlaces` (integer number 0-3, normalised on load by `utils/kpi-decimal-places.ts`, anything else = automatic; an exact digit count, unlike the heatmap's maximum; also passed to widget-group KPI children) fixes the fraction digits of a numeric value, a negative value rounding to zero shows no sign (unset or invalid: two for a fractional value, none for a whole number; AB#7686). Optional `valueMultiplier` scales numeric query values before display (e.g. Σ(kW samples every 10 s) × 10/3600 → kWh; window-independent because SUM is linear; negate for signed magnitudes like battery discharge). **Formula mode** (`valueMode: 'formula'`) computes the value from a formula over variables; any KPI can publish its raw value via `outputVariableName` — see *Widget Output Variables and KPI Formulas* | runtimeEntity, persistentQuery, aggregation, static |
| `gauge` | Arc, Circular, Linear, or Radial gauge. **Formula mode** (`valueMode: 'formula'` + `formula`, static data source; AB#7950) computes the value from a formula over variables exactly like the KPI — see *Widget Output Variables and KPI Formulas*. The pointer is clamped to `min`/`max` (it stops at the scale end), the label shows the real value | runtimeEntity, persistentQuery, aggregation, static |
| `barChart` | Bar/Column chart; series from several queries and formula series matched per category (AB#7953) — see *Bar chart: series from several queries*; `categoryLabels` / `seriesLabels` name categories and dynamic series — see *Chart value labels* | persistentQuery, constructionKitQuery |
| `pieChart` | Pie/Donut chart; `categoryLabels` names the slices — see *Chart value labels* | persistentQuery, constructionKitQuery |
| `table` | Data grid with pagination | persistentQuery |
| `entityCard` | UML-style entity display | runtimeEntity |
| `entityWithAssociations` | Entity with relationships | runtimeEntity |
| `statusIndicator` | Traffic light status | serviceCall, aggregation |
| `serviceHealth` | Backend service health | serviceCall |
| `statsGrid` | Multiple KPIs in a grid | aggregation, persistentQuery (per stat; runtime + stream-data) |
| `summaryCard` | Compact data tiles | runtimeEntity, aggregation, persistentQuery (per tile; runtime + stream-data) |
| `process` | Process diagram (HMI); several named data bindings, each with its own entity selector (AB#8023) — see *Process Widget data bindings* | runtimeEntity, persistentQuery (runtime + stream-data) |
| `markdown` | Static markdown content with themed styling | static |
| `attentionList`, `adapterStatus`, `ckModelState`, `pipelineExecutions` | Cockpit widgets (AB#5558) — see *Cockpit Widgets* | none (static) |
| `recentItems` | The viewer's recently opened places from the host (`COCKPIT_RECENT_ITEMS`, AB#5558) — see *Cockpit Widgets* | none (static) |
| `heatmap` | Day × time-slot density grid (count/sum/avg/weightedAvg per slot, see *Heatmap rollups and own window*). Date: the cell matching `dateField`; for stream-data rows with `dateField` `timestamp` the row's top-level `timestamp` (stream-data cells hold only value columns, AB#7938) | persistentQuery (runtime + stream-data) |

> **Heatmap color modes.** `HeatmapWidgetConfig.colorMode` selects how cells are
> colored:
> - `gradient` (default): relative shading across the data's own min/max using the
>   chosen `colorScheme`; empty (0) cells are transparent.
> - `threshold`: absolute ok/warn/high bands around a target count — a cell equal to
>   the target is green, below it (including empty 0-cells) amber, above it red.
>   The target comes from `thresholdTarget` when set, otherwise it is auto-derived
>   from the number of asset-scoped source rtIds (the `entitySelectorId` binding) —
>   e.g. the EnergyMeasurements under a picked MeteringPoint, so a "healthy" 15-min
>   slot holds exactly one value per source. Falls back to gradient when no target
>   can be resolved.

> **Heatmap rollups and own window (AB#7956).** Pure helpers in
> `widgets/heatmap-widget/heatmap-buckets.ts` (unit-tested):
> - `aggregation: 'weightedAvg'` with `valueField` (sum column) and `weightField` (count column):
>   cell = Σ sum / Σ count (`aggregateHeatmapEntries`); both fields resolve with `findCellForField`
>   (exact name first), rows without a finite value or weight are skipped. An empty cell is `null`
>   (transparent, no label, tooltip "No data"); for count/sum/avg an empty cell stays 0 as before,
>   and `isEmptyCell` treats 0 as empty only for those.
> - `timestampIsBucketEnd` + `bucketWidthMinutes`: rows move back by the width to their bucket start
>   before bucketing (`heatmapBucketShiftMs`); ignored with `dateEndField`.
> - Hour slots (`heatmapHourSlot`) follow the board time zone incl. DST: the repeated wall-clock
>   hour of a fall-back day is its own y row `HH:00 (2)` (slot index `2 × hour + 1`), so the day has
>   25 hours; ordinary days keep 24 rows.
> - `timeWindow: { value, unit }` (`hours|days|weeks|months`): `resolveHeatmapTimeWindow` gives the
>   rolling `{from, to}` (`TimeRangeUtils.getRelativeRange`, `from` floored to the full hour) that
>   replaces `resolveStreamDataTimeArgs`; the scope check is then called with `ignoreTimeFilter`
>   true (the AB#7582 host gate does not apply). Stream data only; the widget shows a
>   `Last N <unit>` badge in its body (the tile header belongs to the view).
> - Persistence omits all four keys when unset; an invalid stored window is dropped on load.

> **Per-cell persistent queries (stats-grid / summary-card).** Each stat / tile can
> draw its value from a persistent query instead of a runtime aggregation. The
> query may be runtime or stream-data — switching is a configuration change
> (`StatItem.persistentQuerySource` / `SummaryCardTile.persistentQuerySource`,
> shape {@link PersistentQueryCellSource}). The shared
> `mm-persistent-query-cell-editor` surfaces the query picker plus the SD-only
> time-filter opt-out (hidden for runtime queries) and the entity-selector
> asset-scope (both families, AB#7725), exactly like the KPI/gauge widgets. Value extraction by `queryMode`
> (simpleCount / aggregation / groupedAggregation) is shared via
> `utils/persistent-query-cell.ts`.

> **Bounded picker reads.** The asset repository's runtime query guard refuses runtime-entity reads
> without `first` or with `first` above 1000. Every picker therefore passes its variables **inside
> `variables`** of Apollo `fetch()` (never at the top level behind a cast: Apollo then sends none of
> them) and reads one page:
> - persistent-query pickers (`mm-persistent-query-cell-editor`, process widget binding cards) use
>   `persistentQueryPickerVariables(text)` (`utils/persistent-query-picker.ts`): `first` 100 and the
>   typed text as a server-side `name` LIKE field filter, so a query beyond the first page is found;
> - the process diagram picker uses `processDiagramListVariables(text)` (`process-data.service.ts`):
>   `first` 100 and the text as a `searchFilter` of type `ATTRIBUTE_FILTER` on `name`. Never leave out the
>   type: the server then runs a full-text search, which returns the process diagrams unfiltered.
>
> A failed persistent-query load ends the loading state and shows "Could not load the queries."
> (`role="alert"` under the combobox and as its no-data text); a newer search wins over a slower,
> older one. `testing/persistent-query-server.fixtures.ts` answers like a guarded asset repository
> (refuses a read without `first`, applies the LIKE filter) for specs with more than one page.

> **Table row action and value markers (AB#7728).** `TableWidgetConfig.rowAction: { label }` is
> offered as an `mm-list-view` row action (`rowActions` / `(rowAction)`, eye icon) only when the host
> provides `MESHBOARD_TABLE_ROW_ACTION_HANDLER` (`utils/meshboard-table-row-action.ts`, same pattern as
> `MESHBOARD_LABEL_RESOLVER`); the handler gets `{ widgetId, widgetTitle, meshBoardRtId, actionLabel, row }`.
> `valueMarkers: [{ field, tooltip, icon?, color?, showValue? }]` renders the field's cells with
> `TableValueMarkerCellComponent` (`dataType: 'component'`): icon + tooltip when
> `isPositiveMarkerValue` (number / numeric string > 0), plus the value with `showValue`, empty otherwise — for configured and
> query-derived columns. Both keys are written to the `Config` JSON only when set
> (`parseTableRowExtras` drops foreign values) and edited in the table config dialog.
> `labelFields: string[]` offers the named columns to `MESHBOARD_LABEL_RESOLVER` whatever their type
> (string and number cells, `value` as text); `Config` JSON only, kept by a dialog save.

### Widget Configuration Interface

```typescript
interface BaseWidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  col: number;        // Grid column (1-based)
  row: number;        // Grid row (1-based)
  colSpan: number;    // Width in columns
  rowSpan: number;    // Height in rows
  configurable?: boolean;
  dataSource: DataSource;
}
```

### Markdown Widget

The Markdown Widget displays static markdown content with customizable styling via CSS variables. It supports variable interpolation for dynamic content.

**Configuration Interface:**

```typescript
interface MarkdownWidgetConfig extends BaseWidgetConfig {
  type: 'markdown';
  content: string;           // Markdown content
  resolveVariables?: boolean; // Replace $var with MeshBoard variables
  padding?: string;          // CSS padding (default: '16px')
  textAlign?: 'left' | 'center' | 'right';
}
```

**Features:**
- Full GitHub Flavored Markdown (GFM) support via `ngx-markdown`
- Themed rendering via CSS custom properties (neutral defaults, customizable by host app)
- Variable interpolation using `$variableName` or `${variableName}` syntax
- Configurable padding and text alignment
- Edit/Preview toggle in configuration dialog

**Styling Note:** The markdown prose styles should use CSS custom properties with neutral defaults. Host applications can override these to match their theme. Avoid hardcoding theme-specific colors in the library.

**Lazy loading (AB#5621):**
The widget and its config dialog render through `LazyMarkdownComponent` (`mm-lazy-markdown`), which loads
`ngx-markdown` (and `marked`) with a bare-specifier `import('ngx-markdown')` on first render. Never import
`ngx-markdown` statically in this library: the widget registry is eager, so a static import would put
`ngx-markdown`/`marked` into the initial bundle of every host showing a MeshBoard. (A relative dynamic import
would not help — ng-packagr inlines it into the FESM.) No root `provideMarkdown()` is required; if the host
provides `MarkdownService` (e.g. `provideMarkdown({...})`), that configuration is used, otherwise the component
creates its own environment injector with `provideMarkdown()`.

**Example Usage:**

```typescript
const markdownWidget: MarkdownWidgetConfig = {
  id: 'markdown-1',
  type: 'markdown',
  title: 'Welcome',
  col: 1, row: 1, colSpan: 2, rowSpan: 2,
  dataSource: { type: 'static' },
  content: `# Welcome to $dashboardName

This dashboard shows data for **$customerName**.

## Features
- Real-time monitoring
- Historical analysis
- Alerts and notifications`,
  resolveVariables: true,
  textAlign: 'left'
};
```

---

## Variable System

MeshBoards support variables for dynamic content:

```typescript
interface MeshBoardVariable {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'datetime';
  source: 'static' | 'timeFilter' | 'entitySelector' | 'widget';
  value: string;
  defaultValue?: string;
  entitySelectorId?: string;     // Which entity selector generated this variable
  widgetId?: string;             // Which widget published this variable (source 'widget')
}
```

**Variable Sources:**
- `static` - User-defined value
- `timeFilter` - Auto-generated from time range picker
- `entitySelector` - Auto-generated from entity selector selections (toolbar or fixed)
- `widget` - Published at runtime by a widget's output variable (see below); never persisted

**Date values.** A `date` variable stores a calendar day `yyyy-MM-dd` in the browser's local time zone
(`utils/variable-date.ts`: `toLocalDateKey` to store, `parseLocalDateKey` to show it as local midnight); never use
`toISOString()` (UTC day) or `new Date('yyyy-MM-dd')` (UTC midnight) for it. A `datetime` variable stores the exact
instant (`toISOString()`). Spec: `components/variables-editor/variables-editor.date-time-zone.spec.ts` (Vienna and
New York, cleared field, midnight).

**Usage in Widget Configs:**
- `${variableName}` - Bracket syntax (recommended)

**Example:**
```typescript
// Variable
{ name: 'customerId', type: 'string', source: 'static', value: 'C-001' }

// In filter config
{ attributePath: 'customerId', comparisonValue: '$customerId', operator: 'eq' }
```

### Widget Output Variables and KPI Formulas (AB#5364, gauges AB#7950)

**Output variables.** Any KPI widget (query, runtime entity, static or formula) can set
`outputVariableName`. The widget then publishes its displayed **raw** value — for query
KPIs the value after `valueMultiplier`, not the formatted display string — through
`MeshBoardStateService.setWidgetVariable`. Widget variables live in a transient signal
next to the config (`_widgetVariables`), so publishing causes no persistence and no dirty
state. `getVariables()` merges them in (a config variable wins on a name clash), and every
write path (`setVariableValue`, `addVariable`, …) builds on the config variables only, so a
widget variable never reaches the description blob. They are cleared on board switch, when
the widget is destroyed, when the output name is removed, while the value is pending and
while the widget is in error (failed load). During a refresh the last value stays
published, so dependent formulas do not flicker to `-`.

**Formula mode.** `KpiWidgetConfig.valueMode: 'formula'` with `formula`, e.g.
`(${a} - ${b}) / 1000`; the data source stays `{ type: 'static' }`. The value is computed
live in a `computed()` (no `loadData()`), using `utils/meshboard-formula.ts`:

| Function | Purpose |
|---|---|
| `rewriteFormula(formula)` | `${name}` / `$name` → safe identifier `__v_<name>` (no clash with built-ins like `max`, `E`) |
| `validateFormula(formula, names, evaluator)` | Syntax + unknown variables (bare identifiers count as unknown) |
| `evaluateFormula(formula, variables, evaluator)` | `ok` / `error` / `pending` (a referenced variable is missing or empty → the widget shows `-`) / `nonFinite` (see below) |
| `requireNumericFormulaResult(result)` | Turns a string/boolean `ok` into the error *Result is not a number* (gauge) |
| `validateFormulaField(formula, variables, declaredNames, evaluator)` | The ONE validation of the formula field: `validateFormula` against the variable names plus declared names |
| `declaredFormulaVariableNames(widgets, selectors, excludeWidgetId)` | Names that exist without a value yet: other KPIs' outputs, entity-selector variables |
| `formulaPreviewText(result)` | Preview text of the formula field |
| `findVariableCycles(widgets)` | IDs of formula KPIs that depend on their own output, directly or indirectly |

The evaluator is the `ExpressionEvaluatorService` of `@meshmakers/octo-process-diagrams`
(expr-eval-fork): `+ - * / % ^`, parentheses, `min`, `max`, `abs`, `round`, `? :` plus the
process-diagram helpers (`clamp`, `lerp`, …). Variable values are strings: numeric strings
(dot as decimal separator) become numbers, `true`/`false` become booleans.

**Non-finite rule (AB#7950).** A result of `Infinity` or `NaN` (division by zero, e.g. PV = 0 at
night) is status `nonFinite`, not an error: KPI and gauge show `-` with the reason
(`NON_FINITE_FORMULA_REASON`) as tooltip on the value, and the KPI publishes no output value.
Before AB#7950 it was the widget error state.

**Gauge formulas (AB#7950).** `GaugeWidgetConfig.valueMode: 'formula'` + `formula`, data source
`{ type: 'static' }`, evaluated live in a `computed()` like the KPI (no `loadData()`). The result must
be a number (`requireNumericFormulaResult`); a gauge publishes no output variable, so it is never
part of a cycle. What the gauge shows:

| Situation | Gauge |
|---|---|
| referenced variable empty or not yet published | label `-`, pointer at the scale start, no error (linear gauge: label only) |
| syntax / evaluation error | widget error state with the message |
| non-finite result | label `-` with the reason as tooltip |
| string / boolean result | error *Result is not a number* |
| value outside `min`/`max` | pointer stops at the scale end (`pointerValue`), label shows the real value |

Keep a percentage on its scale with the clamp pattern, e.g. Autarkie
`max(0, min(100, (1 - ${import} / ${consumption}) * 100))`. Persistence: a formula gauge is written
with `dataSourceType: 'static'` and `valueMode`/`formula` in the config; every other gauge keeps its
encoding byte-identically, and switching away from Formula clears `valueMode`/`formula`.

**Reactivity.** Formulas, the KPI comparison text and markdown content read
`getVariables()` inside `computed()`s and update immediately. Query filters of other widgets
resolve variables when they load, so they pick up a published value on the next refresh.

**Cycles.** The config dialog refuses to save a formula/output combination that closes a
cycle (`cycleError`). At runtime a widget in a cycle shows *Circular variable reference* and
publishes nothing, so a cycle can never ping-pong values between widgets. A reference whose
name is also a configured MeshBoard variable resolves to that variable (config wins) and
therefore creates no dependency on the widget publishing the same name.

**Shared formula field (AB#7950).** `mm-meshboard-formula-field` (`components/formula-field/`,
exported as `FormulaFieldComponent`) is the formula input of every config dialog: `[(formula)]`,
`[variables]` (operands with their current values, drive the preview and the insert buttons),
`[declaredNames]` (names known without a value), `[numericOnly]` (preview applies
`requireNumericFormulaResult`), `[clampHint]` (shows the clamp pattern). It renders the hint, the
validation message (`role="alert"`), the preview and the variable buttons; the label is linked to the
input (`focusableId`) and the input is described by hint and message. Dialogs never re-implement the
check: they call `validateFormulaField` with the same inputs for Save. The line chart formula
series (AB#7952) reuse it with the series keys as variables and `[showPreview]="false"`; the optional
inputs `variablesLabel`, `namesNoun`, `syntaxHint`, `emptyVariablesText` adapt the wording.

**Config dialog.** A fourth data-source button **Formula** (the shared formula field above) and
an **Output Variable** field for all modes (`isValidVariableName`, no clash with a config
variable or another widget's output). Formula validation also accepts names that are declared
but carry no value yet — other KPIs' `outputVariableName` (still loading, pending or in error)
and the variables of entity selectors (`attributeMappings[].variableName`, `<id>_rtId`,
`<id>_rtCkTypeId`) before an entity is picked; the preview shows them as pending.

---

## Entity Selectors

Entity selectors populate MeshBoard variables from a selected entity's attributes. They come in two modes:

- **Toolbar mode** (`showInToolbar: true`, default): Users select an entity from a dropdown in the toolbar
- **Fixed mode** (`showInToolbar: false`): Variables are resolved from a pre-configured default entity (no UI)
- **Follower** (`followsSelectorId` set, AB#7722): no UI; takes the pick of another (leader) selector — see *Leader/follower selectors*
- **Dependent** (`scopeSource` set, AB#7915): keeps its own picker, which lists only the entities reached from the leader's pick — see *Dependent selectors*

This unified mechanism replaces both the old "runtime entity variables" and the toolbar entity selector concepts.

### Configuration

Entity selectors are configured in the MeshBoard Settings Dialog (4th tab "Entity Selectors"):

```typescript
interface EntitySelectorConfig {
  id: string;                  // Stable ID for URL params (e.g., "mp")
  label: string;               // Display label (e.g., "Metering Point")
  ckTypeId: string;            // CK type to select from
  attributeMappings: EntitySelectorAttributeMapping[];
  showInToolbar?: boolean;     // Show in toolbar (default: true). If false, uses defaultRtId
  defaultRtId?: string;       // Pre-selected entity (required when showInToolbar=false)
  childScope?: EntitySelectorChildScope; // One hop or a multi-hop path for stream-data widgets (see below)
  followsSelectorId?: string; // Leader selector id (AB#7722) — see *Leader/follower selectors*
  filters?: WidgetFilterConfig[]; // Picker filter (AB#7724) — see *Picker filter*
  scopeSource?: EntitySelectorScopeSource; // Leader + path (AB#7915) — see *Dependent selectors*
  selectedRtId?: string;      // Current selection (transient, not persisted)
  selectedDisplayName?: string; // Current display name (transient)
}

interface EntitySelectorAttributeMapping {
  attributePath: string;       // Attribute path on the entity
  variableName: string;        // Variable name to populate (e.g., "meteringPointName")
  attributeValueType?: string; // Attribute value type
}

// Association traversal turning the picked entity into the source rtIds a
// stream-data widget scopes by (e.g. MeteringPoint → EnergyMeasurement rtIds).
interface EntitySelectorChildScope {
  targetCkTypeId?: string;     // One-hop form: type that keys the archive (e.g. EnergyMeasurement)
  roleId?: string;             // One-hop form: association role (e.g. "System/ParentChild")
  direction?: 'in' | 'out';    // One-hop form: direction (default 'in' — System/ParentChild children are inbound)
  path?: EntitySelectorScopeHop[]; // Multi-hop form (AB#7723): 2..MAX_SCOPE_HOPS hops, wins when non-empty
}

interface EntitySelectorScopeHop {
  roleId: string;
  direction?: 'in' | 'out';    // default 'in'
  targetCkTypeId: string;      // source type of the next hop
}

// Dependent selector (AB#7915): the picker lists only what the leader's pick reaches.
interface EntitySelectorScopeSource {
  selectorId: string;          // leader: not a follower, not itself dependent
  path: EntitySelectorScopeHop[]; // 1..MAX_SCOPE_HOPS hops, leader type → this type; always a path
}
```

The `childScope` is configured in the "Child Scope (stream-data)" section of
the entity-selector editor (hop list, see *Multi-hop child scope*). When set, a
selection resolves to the rtIds of the last hop; when absent, the picked
entity's own rtId is the scope. These rtIds feed a widget's `entitySelectorId`
asset-scope binding — see *PersistentQueryDataSource* above.

### Multi-hop child scope (AB#7723)

A child scope is either the original **one-hop form** (top-level
`targetCkTypeId` / `roleId` / `direction`) or a **path** of 2 to
`MAX_SCOPE_HOPS` (5) hops, e.g. site → system → device. Helpers:
`utils/entity-selector-scope-path.ts` (pure, unit-tested): `scopePlan` (none /
single / path / invalid), `resolveScopePath`, `scopeHopsOf` /
`childScopeFromHops` (editor mapping), `scopeHopsValidationError`.

Resolution contract (view, `resolveEntitySelectorScopeRtIds`):

| Config | Resolution |
|---|---|
| no `childScope`, or incomplete top-level fields without `path` | the picked entity's own rtId (unchanged) |
| one-hop form | one `fetchAssociationTargets` request — exactly the pre-AB#7723 request and result |
| `path` (non-empty; wins over the top-level fields) | hop by hop; hop n's sources are the de-duplicated targets of hop n-1, its source type is hop n-1's target type; scope = distinct rtIds of the last hop |
| `path` with more than 5 hops, or a hop without role / target type | **failed** scope (notice, no data, no request) |

- **Query cost:** each hop is ONE batched step over all its sources —
  `MeshBoardDataService.fetchAssociationTargetRtIds` sends `runtimeEntities(rtIds:)`
  with the association targets nested (`getAssociationTargetRtIds`, rtIds only, no
  attributes), `ASSOCIATION_HOP_SOURCE_BATCH` (100) sources per request, the
  batches of a hop in parallel, `ASSOCIATION_HOP_TARGETS_PER_SOURCE` (1000)
  targets per source with a console warning when a source has more. Never one
  request per entity.
- **Empty hop** → no further hop is requested, resolved **empty** (`noTargets`).
- **Failed hop** → **failed** scope (AB#7721 notice, logged once).
- **Stale pick** → `resolveScopePath` checks the selector's sequence number after
  every hop and stops (returns `null`, nothing applied) once a newer pick started.
- Followers (AB#7722) resolve their own `path` from the leader's pick.
- **Editor** (`EntitySelectorScopePathEditorComponent`, wireframe agreed by Freya
  in AB#7723): hop list with add (max 5), remove, move up/down (icon buttons with
  `aria-label`/title, focus stays on the moved hop); per hop an "Association"
  dropdown from `getCkTypeAssociationRoles` of the hop's source type (role +
  direction + base target in one entry, plus "Other role…" for free text) and a
  target-type picker restricted via `derivedFromRtCkTypeId` to the association's
  target; a hop whose role is not defined on its (new) source type keeps its
  values and shows "Association <role> is not defined on <type>." (warning, does
  not block); metadata that cannot be loaded shows a hint and free-text fields;
  an incomplete hop blocks saving (Kendo `k-invalid` + message); empty state and
  path line. Followers use the same component.
- **Persistence:** the editor saves no hops as no `childScope`, one hop in the
  top-level form (older library versions keep reading it) and two or more hops as
  `{ path }` only. `MeshBoardPersistenceService` carries `childScope` verbatim, so
  `path` round-trips through save/reload and export/import, and one-hop boards
  encode byte-identically (`meshboard-persistence.entity-selector-multihop.spec.ts`,
  fixture `testing/entity-selector-scope-path.fixtures.ts`). An older library
  reading a `path`-only scope sees no top-level hop and scopes by the picked
  entity itself.

### Leader/follower selectors (AB#7722)

A widget binds exactly one selector and a selector has one child scope, so one
visible pick could scope only widgets of one target type. A **follower**
(`followsSelectorId: '<leader id>'`) closes that gap: one visible leader (e.g. a
site) drives any number of hidden followers, each with its own `childScope`
(e.g. site → devices, site → sensors, or a multi-hop path, AB#7723), so one pick
rescopes widgets of different target types. Helpers: `utils/entity-selector-follow.ts` (pure, unit-tested).

Resolution contract (view, `resolveEntitySelectorVariables`):

| Leader state | Follower |
|---|---|
| has a pick (route data, URL, its `defaultRtId`, or a toolbar pick) | takes that pick: same `selectedRtId` / display name; variables from its own `attributeMappings` + `<followerId>_rtId` / `_rtCkTypeId` of the leader's picked entity; scope from its own `childScope` |
| pick pending | **pending** too (marked in the same synchronous step as the leader, AB#7721) |
| pick has nothing on the follower's path | resolved **empty** (`noTargets`) — widgets show no data, no query |
| pick fails (entity not found, lookup threw) | `failed` like the leader |
| no pick | the follower's own `defaultRtId` (resolved standalone), else **no scope** (persisted scope, AB#7721) |
| pick cleared | as "no pick" |

Rules:
- One entity fetch serves the leader and all its followers; each gets its own
  scope sequence number, so a slower resolution of an older pick never
  overwrites a follower's newer state (variables and selection included).
- The follower's `ckTypeId` is the leader's: the editor fixes it, and the view
  resolves with the leader's type even if a stale type is stored (`effectiveSelector`).
- **One level only.** A follower cannot lead (`followersOf` ignores followers of a
  follower). An unknown, self or chained `followsSelectorId` is treated as "leader
  has no pick" plus one `console.warn` on board load; the editor prevents it.
- Followers never render a picker (`showsInToolbar`), are never written to the URL
  and ignore `es_<followerId>` params and route data: a URL with only the leader's
  `es_` param restores every follower. `setEntitySelector` / `clearEntitySelector`
  on a follower warn and do nothing.
- Editor ("Follows" field, wireframe agreed in AB#7722): lists other non-follower
  selectors; choosing a leader fixes the CK type (default entity and mappings of a
  different previous type are cleared with a notice), hides "Show in Toolbar" and
  makes mappings and the default entity optional; a followed selector cannot
  follow (dropdown disabled, message names its followers); back to none = CK type
  editable, "Show in Toolbar" unchecked. The list badge shows `Follows: <leader>`
  or a `Follows: missing` error badge; removing a leader asks for confirmation
  naming its followers (`ConfirmationService`, when the host provides it).
- Persistence: `followsSelectorId` is in the selector whitelist of
  `MeshBoardPersistenceService.encodeVariablesInDescription` and omitted when
  empty, so boards without followers encode byte-identically; export/import
  carries the description verbatim (`meshboard-persistence.entity-selector-follow.spec.ts`).

### Picker filter (AB#7724)

`filters` narrows what a selector's pickers list (e.g. only the electrical
systems of a type that also models heating circuits). Helpers:
`utils/entity-selector-filter.ts` (`hasPickerFilter`, `pickerFieldFilters`,
`withPickerFilters`, `unresolvedFilterVariables`, texts).

- **Shape:** the widget filter type `WidgetFilterConfig` (`attributePath`,
  `operator`, `comparisonValue`); rows combine with **AND**; every operator of
  the shared `mm-field-filter-editor` (octo-ui) is allowed — the same set as
  widget filters (GraphQL `FieldFilterOperators`).
- **Server side:** the rows are converted with
  `MeshBoardVariableService.convertToFieldFilterDto` (board variables
  substituted, exactly like widget filters) and sent as GraphQL `fieldFilter`
  of the `runtimeEntities` query. `withPickerFilters` wraps the query service so
  every fetch of the octo-services data sources (`RuntimeEntitySelectDataSource`
  dropdown, `RuntimeEntityDialogDataSource` search dialog) carries the rows in
  front of its own text-search row — the search keeps working on top of the
  filter, and nothing is filtered on the client. Without rows the original
  query service is used, so an unfiltered picker sends the query it always sent.
- **Variables:** the toolbar gets the board variables (`[variables]` from the
  view, `MeshBoardStateService.getVariables()`) and rebuilds its data sources
  when the resolved filter changes (cache key = CK type + resolved rows). A
  variable without a value behaves as in widget filters: an empty value is sent
  as `''`, an unknown/unset one keeps its `$name` placeholder (usually matches
  nothing); the picker's empty-list text then names the variable.
- **Toolbar texts** (wording agreed with the Studio PO): empty list
  "No <label> found. This board only lists <label> that match its filter."
  (+ "The filter uses $x, which has no value yet."); dialog title
  "Select <label> (filtered)". The search dialog's grid keeps Kendo's
  "No records available" (shared-ui has no message input for it).
- **Followers** have no picker: `pickerFieldFilters` ignores their rows, the
  editor hides the section ("A follower takes the leader's pick. Set the filter
  on <leader>."), says that hand-edited rows are ignored and drops them on save.
- **Defaults and URL picks:** the filter affects the listing only. A
  `defaultRtId`, an `es_<id>` URL pick or route data that does not match is
  applied exactly as before; the view never queries the filter to validate a
  pick (`meshboard-view.entity-selector-filter.spec.ts`).
- **Editor** (section "Picker filter" under CK Type, shown once a CK type is
  chosen; wireframe approved by Freya with changes in AB#7724): the shared
  `mm-field-filter-editor` with the board's static variables plus the other
  selectors' mapped variables; the default-entity picker applies the filter too
  (rows with a variable the editor cannot substitute are left out there). A
  debounced server check (`runtimeEntities` with `rtId` + rows, `first: 1`)
  warns "The default entity does not match the picker filter. It still loads,
  but users cannot pick it again." — never blocking save; a failed check says
  "Could not check the default entity.", a filter with a view-time variable
  says the check is skipped. The list shows a "N filters" chip.
- **Persistence:** `filters` is in the selector whitelist of
  `encodeVariablesInDescription`, reduced to the three filter fields and omitted
  when empty — boards without filters encode byte-identically; export/import
  carries the description verbatim (`meshboard-persistence.entity-selector-filter.spec.ts`,
  fixture `testing/entity-selector-filter.fixtures.ts`).

### Dependent selectors (AB#7915)

Three selector roles: a **leader** is any selector others refer to; a **follower**
(`followsSelectorId`, AB#7722) has no picker and takes the leader's pick; a
**dependent** (`scopeSource`) keeps its own picker, but while the leader has a
pick the picker lists only the entities reached from that pick through
`scopeSource.path` — the *picker scope* (e.g. only the rooms of the picked
site). Helpers: `utils/entity-selector-scope-source.ts` (pure, unit-tested):
`resolveScopeSource`, `dependentsOf`, `pickerScopeView`, `leaderDisplayName`,
the texts, and the query wrappers `withoutListing` / `deferredPickerQuery`.

- **Shape:** `{ selectorId, path }`, `path` = 1–`MAX_SCOPE_HOPS` hops of the
  AB#7723 hop shape from the leader's CK type to the dependent's CK type,
  always stored as a path (no one-hop shorthand). One level only: the leader is
  neither a follower nor itself dependent. A dependent may itself lead followers.
- **Resolution (view):** whenever the leader's pick resolves
  (`resolveEntitySelectorVariables` — toolbar pick, URL / route / default pick on
  load, `setEntitySelector`), `pickWithDependents` → `settleDependentsOf` marks
  every valid dependent's picker scope pending in the same synchronous step and
  `resolvePickerScope` walks its path with `resolveScopePath` +
  `MeshBoardDataService.fetchAssociationTargetRtIds` (one batched request per
  hop, distinct rtIds of the last hop, an empty hop ends the walk). The leader's
  pick waits for a dependent only when that dependent's pick has to be decided
  (it has a pick or a default, AB#7916); otherwise the picker scope resolves in
  the background. A per-dependent sequence number discards a late resolution
  of an earlier leader pick. The result is kept in
  `MeshBoardStateService.pickerScopes` (`setPickerScopePending` /
  `setPickerScopeRtIds` / `setPickerScopeFailed` / `clearPickerScope`), next to
  the AB#7721 widget scopes and cleared on board switch. Clearing the leader
  clears its dependents' picker scopes. The dependent's own widget scope
  (its pick, its `childScope`) is unaffected.
- **Picker (toolbar `[pickerScopes]`):**

  | Picker scope | Dropdown and search dialog |
  |---|---|
  | leader has no pick (no entry) | lists without the scope, exactly as before |
  | `pending` | the fetch waits until the scope settles (the input shows its loading state); **no** listing query is sent meanwhile |
  | resolved, ≥1 rtId | field filter `rtId IN (scope)` (`QueryExecutorService.withRtIdScope`, as AB#7725), AND-combined with the AB#7724 filter rows and the text search via `withPickerFilters`; server-side, paging keeps working |
  | resolved, 0 rtIds | lists nothing, no query; text `No <label> in <leader>.` (+ the filter sentence when a filter is set) |
  | `failed` (a hop failed) or an invalid configuration | lists nothing, no query; text `Could not load the <label> of <leader>.` — never the unscoped list |

  `<leader>` is the leader's picked display name (else its label, else its id).
  The texts are set as `noEntitiesFound` **and** `minCharactersHint`, so they show
  as soon as the dropdown opens. The search dialog shows an empty grid (shared-ui
  has no message input for it). The data-source cache key contains the picker
  scope (`pending:<id>`, `in:<rtIds>`, `none`), so a leader change gives the
  dependent fresh data sources; selectors without scope source keep the exact
  pre-AB#7915 key and query.
- **Invalid configuration** (unknown or self leader, leader is a follower or
  dependent, more than 5 hops, no hop, hop without role or target type): one
  `console.warn` per board load and a failed picker scope. A follower with a
  `scopeSource` warns too; followers have no picker and ignore it.
- **Backend:** `runtimeEntities` resolves `rtId` field filters with collection
  values to an `_id $in` match (`RtEntityFieldFilterResolver` in the MongoDB
  engine), combined with the other field filters by AND. Checked on test-2
  (2026-10-30, a room type of a solution tenant): `rtId IN` alone, with
  `rtDisplayName LIKE` and with an attribute `EQUALS` row each returned exactly
  the expected subset.
- **Pick lifecycle:** see *Dependent pick lifecycle (AB#7916)* below.
- **Editor (AB#7917, wireframe agreed by Freya):** section "List only entities
  inside" of `mm-entity-selector-editor`, shown for a non-follower with a CK type
  (after *Picker filter*). "Inside the pick of" offers other selectors that are
  neither followers nor dependent; the path is `mm-entity-selector-scope-path-editor`
  with `[sourceCkTypeId]` = the leader's type and `[lockedTargetCkTypeId]` = the
  selector's type (last hop read-only, new hops go in front of it, it never moves,
  removing it makes the previous hop the fixed one). Editor rules are pure functions
  in `components/entity-selector-editor/entity-selector-scope-source-editor.ts`
  (leader options, dependents, `scopeSourceValidationError` on top of
  `resolveScopeSource`, list summary `Inside: <leader> (<n> hops)`). Save writes
  `{ selectorId, path }` (one hop too), "(none)" and followers write nothing (a
  follower's stored one is removed with a notice). A selector with dependents can
  neither pick a leader nor follow one. The default check resolves the leader's
  `defaultRtId` through the path (`MeshBoardDataService` resolved lazily via the
  injector, so specs without a dependent default need not provide it) and warns,
  never blocks. Specs: `entity-selector-editor.scope-source.spec.ts`,
  `entity-selector-scope-source-editor.spec.ts`, the locked block of
  `entity-selector-scope-path-editor.component.spec.ts`.
- **Persistence:** `scopeSource` is in the selector whitelist of
  `encodeVariablesInDescription`, reduced to `selectorId` and the hop fields and
  omitted when unset — boards without dependents encode byte-identically;
  export/import carries the description verbatim
  (`meshboard-persistence.entity-selector-scope-source.spec.ts`, fixture
  `testing/entity-selector-scope-source.fixtures.ts`).

### Dependent pick lifecycle (AB#7916)

A dependent never keeps a pick outside its leader's pick. Pure helpers in
`utils/entity-selector-scope-source.ts`: `nextDependentPick(current, default,
pickerScope)` and `isInPickerScope(rtId, pickerScope)`. View methods:
`pickWithDependents`, `settleDependentsOf`, `releaseDependentsOf`,
`needsPickWithoutOwnPick`, `acceptsDependentPick`.

| Event | Dependent |
|---|---|
| leader picked (toolbar, host, load) — dependent has a pick or a default | in the same synchronous step the dependent **and its followers** are marked `pending` (bound widgets show loading, never the old pick's data); after the picker scope resolved: pick in scope → kept; else `defaultRtId` in scope → default; else no pick |
| leader picked — dependent has neither pick nor default | at once `needsPick`; its followers without own default too (no waiting for the hops) |
| picker scope resolved empty | no pick, `needsPick` ("Pick a <label>") |
| picker scope failed | no pick, `failed` scope ("Could not resolve the scope of <label>") |
| leader cleared | dependents keep their pick; a dependent without pick (and its followers that needed one) goes back to the persisted scope; a dependent whose decision was still running resolves its current pick again |
| dependent cleared while the leader has a pick | `needsPick` |
| dependent picked (toolbar or `setEntitySelector`) | accepted only inside the picker scope (`isInPickerScope`; a pending scope is awaited); otherwise a console warning and nothing changes or re-queries |

- **One refresh per change.** The leader's toolbar pick, `setEntitySelector`
  and the board load call `triggerRefresh()` once, after the leader, its
  followers, every dependent decision and the dependents' followers settled
  (widgets reload only on a config reference change, so they query exactly once).
- **Stale changes.** Each selector carries a change number
  (`leaderChangeSeq`); a change overtaken by a newer pick or clear of the same
  selector skips its URL write and refresh. The picker-scope sequence number
  (`pickerScopeSeq`) drops the decision of an overtaken leader pick, the scope
  sequence number (`scopeRequestSeq`) its variable and scope writes — with
  S1 → S2 → S3 only the S3 outcome is applied.
- **Narrowed AB#7721 rule.** "No pick ⇒ persisted scope" still holds for every
  selector except a dependent whose leader has a pick (and that dependent's
  followers without own pick): they are `needsPick`, because the persisted scope
  would show entities outside the leader's pick. `primeEntitySelectorScopes`
  sets it before the first widget renders.
- **URL and route data.** The dependent keeps its own `es_<id>` param next to
  the leader's. On load the selectors that are not dependent resolve first; each
  dependent of a picked leader is decided against its picker scope with its
  initial pick (route data > URL > default) as the current pick. A dropped URL
  or route-data pick is logged once (`console.info`) and the URL is rewritten
  with `replaceUrl` — in the same navigation as the initial rtId sync when that
  runs (`entitySelectorUrlParams`), never in a second one. A dependent whose
  leader has no pick keeps its URL pick unscoped, as before.
- Specs: `meshboard-view.entity-selector-dependent-pick.spec.ts` (a real line
  chart per selector, reloaded on every refresh, with a spy on
  `QueryExecutorService`), `utils/entity-selector-scope-source.spec.ts`,
  `services/meshboard-state.service.spec.ts`.

> **Hosts with `keyFields: ['rtId']` (AB#7649).** `getAssociationTargets` selects `rtId` on the
> source entity as well, although nothing reads it: a host whose Apollo cache keys `RtEntity` by
> `rtId` (voest-app) otherwise throws "Missing field 'rtId' while extracting keyFields" on the write,
> and the child scope resolves to nothing. Every RtEntity `items` selection of
> this query carries `rtId` (pinned in `services/association-targets-cache.spec.ts`); keep `rtId` in
> any new RtEntity selection for the same reason.

### Auto-exposed selected-entity rtId / rtCkTypeId

In addition to the mapped attribute variables, every selector automatically
exposes two variables for the selected entity (no `attributeMappings` entry
required):

- `<selectorId>_rtId` — the selected entity's **rtId** (e.g. `$mp_rtId`).
- `<selectorId>_rtCkTypeId` — the selected entity's **CK type** (e.g.
  `$mp_rtCkTypeId`). Sourced from the picked entity's actual `ckTypeId` (which
  may be a subtype of the selector's configured type), falling back to the
  selector's `ckTypeId`.

Use `$<id>_rtId` to scope a **runtime-entity** widget to the selected asset by
parent association, e.g. a filter
`{ attributePath: 'parent_basicEnergyMeteringPoint', operator: 'eq', comparisonValue: '$mp_rtId' }`.

#### Entity card binding to a selector

The **entity card** widget can display whichever entity is picked by a
board-level selector. Its config dialog offers three *Entity source* modes:

- **Fixed entity** — pick a concrete CK type + entity (default, unchanged).
- **Entity selector** — choose a selector from the dropdown; stored as
  `RuntimeEntityDataSource.entitySelectorId`. At render the widget reads the
  selector's `selectedRtId` and the `$<id>_rtCkTypeId` variable.
- **Variable** — type variables into the CK-type / rtId fields (e.g.
  `$mp_rtCkTypeId` / `$mp_rtId`); resolved via `MeshBoardVariableService` before
  the entity is fetched.

The widget skips the fetch (showing nothing) while the resolved rtId/ckTypeId is
empty or still contains an unresolved `$placeholder` — e.g. before a selection
is made. Selection changes re-fetch automatically via the standard
`triggerRefresh()` → `ngOnChanges` path.

> **Stream-data widgets are different.** A stream-data archive has no parent
> column, so a `$mp_rtId` field-filter can't scope an archive query. Use the
> selector's `childScope` + the widget's `entitySelectorId` asset-scope binding
> instead, which scopes by the source rtIds via `streamDataArgs.rtIds`
> (see *PersistentQueryDataSource*). The same binding scopes a **runtime
> persistent query** (`rtId IN` field filter, AB#7725) — prefer it over a
> hand-written `$mp_rtId` filter when the query's own entities are the scope.

An explicit `attributeMappings` entry that produces the same variable name wins
(the synthetic `<selectorId>_rtId` is skipped if already present). The variable is
derived at runtime (`source: 'entitySelector'`) and not persisted.

### URL Parameters

Entity selector selections are synced to URL query parameters for bookmarkability and sharing:

```
?es_<selectorId>=<rtId>
```

Example: `?es_mp=rt-123&es_anlage=rt-456`

Followers (AB#7722) are derived from their leader and never serialized; an
`es_<followerId>` param is ignored.

### URL Sync (`meshBoardSyncUrl`, AB#4457)

`MeshBoardViewComponent` syncs the loaded board's rtId into the URL
(`utils/url-sync.ts`, pure + unit-tested) after the initial load
(`buildInitialUrlWithRtId` at the end of `ngOnInit` — the constructor effect
must skip the initial load because `loadInitialMeshBoard` transiently puts up
a different board) and after every post-init board switch:

- Route has an `:rtId` param → last URL segment is replaced (always on).
- Route has no `:rtId` param → appending the rtId is **opt-in** via the
  `meshBoardSyncUrl: true` route data flag, which requires a matching
  `<path>/:rtId` sibling route (see Refinery Studio's `ui/meshboards`).
- Neither → the URL is never rewritten. Appending to a route without an
  `:rtId` variant falls through to the app's `'**'` wildcard (bounce to home,
  e.g. voest-app) or fails with a `NavigationError` (e.g. energy-community).

> **One navigation per URL write (AB#4819).** Concurrent Router navigations
> supersede each other: the later one wins and is computed from the
> pre-navigation state, silently dropping an in-flight rtId path change (the
> URL then keeps the OLD board's rtId — a copied link opens the wrong board).
> Rules encoded in the component: the board-switch effect runs
> `initializeTimeFilterVariables()` first and `updateUrlWithRtId` serializes
> the active tf_* params into the SAME navigation
> (`utils/time-filter-url.ts`); `writeTimeFilterToUrl` /
> `writeEntitySelectorsToUrl` merge onto `router.url` via
> `applyQueryParams` (never `router.navigate([], {relativeTo})`, which
> resurrects the stale path) and skip no-op writes (an identical-URL
> navigation still cancels an in-flight one before being skipped);
> `isSelectionEqual` compares only the fields the selection type uses, because
> the picker pre-fills unused fields with current-date defaults and a
> field-by-field comparison would report equal selections as changed.

### External Embedding via Route Data

When embedding a MeshBoard in another application, entity selectors can be pre-populated via route data:

```typescript
{
  path: 'dashboard/:id',
  component: MeshBoardViewComponent,
  data: {
    entitySelectors: {
      mp: 'rt-123',        // selectorId: rtId
      anlage: 'rt-456'
    }
  }
}
```

**Priority order:** route data > URL params > defaultRtId > selectedRtId

For a follower: the leader's pick (by the order above) > the follower's own
`defaultRtId`; route data and URL params naming the follower are ignored.

### State Service Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `getEntitySelectors()` | `EntitySelectorConfig[]` | Get all configured entity selectors |
| `getEntitySelector(selectorId)` | `EntitySelectorConfig \| undefined` | Get specific selector by ID |
| `updateEntitySelectors(selectors)` | `void` | Bulk update selector configs |
| `updateEntitySelectorSelection(selectorId, rtId, displayName?)` | `void` | Update one selector's selection |
| `setEntitySelectorVariables(selectorId, values[])` | `void` | Create/replace variables for a selector |
| `clearEntitySelectorVariables(selectorId)` | `void` | Remove variables for a selector |
| `setEntitySelectorScopePending(selectorId)` | `void` | Mark the scope as resolving |
| `setEntitySelectorRtIds(selectorId, rtIds)` | `void` | Store the resolved source rtIds (transient); `[]` = resolved EMPTY scope |
| `setEntitySelectorScopeFailed(selectorId)` | `void` | Mark the scope resolution as failed |
| `clearEntitySelectorRtIds(selectorId)` | `void` | Clear the scope state of a selector |
| `getEntitySelectorScopeState(selectorId)` | `EntitySelectorScopeState \| undefined` | Raw scope state (`pending` / `resolved` / `failed`), `undefined` = no pick |
| `failedEntitySelectorScopeIds` | `Signal<string[]>` | Selectors whose scope resolution failed (board notice) |
| `resolveStreamDataScope(entitySelectorId?, family?, ignoreTimeFilter?)` | `StreamDataScope` | What a bound widget does — host gate (AB#7582, stream data), then the selector scope; see *Scope resolution contract* |
| `resolveEntitySelectorScope(entitySelectorId?)` | `StreamDataScope` | Selector scope only, runtime and stream data alike (AB#7725) |
| `resolveStreamDataRtIds(entitySelectorId?)` | `string[] \| undefined` | Source rtIds of a `scoped` scope, else `undefined` |
| `setEntitySelectorScopeNeedsPick(selectorId)` | `void` | Dependent without pick while its leader has one (AB#7916): `empty` / `noPick` |
| `needsPickEntitySelectorIds` | `Signal<string[]>` | Selectors in `needsPick` (board notice "Pick a <label> to see this data.", AB#7916) |
| `pickerScopes` | `Signal<Record<string, EntitySelectorScopeState>>` | Picker scopes of dependent selectors (AB#7915); no entry = leader has no pick |
| `setPickerScopePending` / `setPickerScopeRtIds` / `setPickerScopeFailed` / `clearPickerScope` / `getPickerScopeState` | — | Write / read one dependent's picker scope (AB#7915) |

### Components

| Component | Selector | Description |
|-----------|----------|-------------|
| `EntitySelectorEditorComponent` | `mm-entity-selector-editor` | Settings editor for managing selectors |
| `EntitySelectorScopePathEditorComponent` | `mm-entity-selector-scope-path-editor` | Hop list of the selector editor: child scope (AB#7723) and the scope source path with a fixed last target (AB#7917) |
| `EntitySelectorToolbarComponent` | `mm-entity-selector-toolbar` | Toolbar rendering entity select dropdowns |

> **Display names (AB#4813).** The entity pickers (`RuntimeEntitySelectDataSource` /
> `RuntimeEntityDialogDataSource` in `@meshmakers/octo-services`) display and search the
> engine-computed `rtDisplayName` (backend guarantees a value — `"<ckTypeId>@<rtId>"`
> fallback when the CK type declares no `displayNameRule`). The dialog's "Name" column and
> the text search bind to `rtDisplayName`; `rtWellKnownName` remains an identifier and is
> no longer shown as the display name.
>
> **Column headers (AB#6082).** `RuntimeEntityDialogDataSource` takes optional column texts as its third
> argument (an object or a function read on every `getColumns()`); a missing member stays English. The MeshBoard
> callers pass the area `RUNTIME_ENTITY_DIALOG_COLUMNS` (`DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES`) as
> `() => texts()`, so the search dialog's headers follow the host language.

### Persistence

Entity selector configs are persisted in the MeshBoard description field alongside variables and time filter config. Transient fields (`selectedRtId`, `selectedDisplayName`) are stripped before persisting. Variables with `source: 'entitySelector'` are derived at runtime and not persisted.

The settings dialog always returns its selector list in `MeshBoardSettingsResult.entitySelectors`, also when it is
empty. `MeshBoardStateService.updateSettings` keeps the selectors only for `entitySelectors: undefined`; an empty list
removes them all (stored as none, so the description carries no selectors). Before, the dialog sent `undefined` for an
empty list and deleting the last selector was not saved.

When the settings are saved, `MeshBoardViewComponent.applySettings` takes the pick of a deleted selector away like a
clear in the toolbar: its variables, its scope and its `es_<id>` URL parameter go, its followers fall back to their own
`defaultRtId` or no pick, its dependents keep their picks, and the widgets reload once without its filter. The dialog
returns the picks and variables as they were when it opened, so `applySettings` leaves out what was just cleared. It only
removes `es_<id>` parameters and adds none: a default written to the URL would outrank a later change of the default.

The editor writes an edited selector anew, without its pick, so `applySettings` takes the pick from the state for every
selector that still exists. Which edited selectors keep it:

| Edit | Pick |
|---|---|
| label, picker filter, attribute mappings, child scope (anything `selectorSettingsKey` sees except the cases below) | kept; variables and scope resolved again with the edited settings, widgets reload once, no page reload |
| CK type, followed selector, following starts or stops (`editTakesPickAway`) | cleared like a deleted selector, then the selector starts as on board load: its leader's pick, else its default, else no pick |
| default entity, while the old default was the pick | cleared the same way and replaced by the new default; a pick other than the old default stays |
| scope source of a dependent | kept only when it lies inside the new picker scope (`pickWithDependents`); a dropped pick leaves the URL |

`utils/entity-selector-settings.ts` `selectorSettingsKey` compares the stored settings without the transient pick, with
object keys sorted and `undefined` left out. A new selector starts as on board load too. Spec:
`containers/meshboard-view/meshboard-view.entity-selector-edit.spec.ts` (one case per row).

The comparison only works while the board state stays untouched until `applySettings`: the name inputs of the attribute
mappings bind with `ngModel` to the mapping objects. So the selectors are copied down to their mappings three times:
`MeshBoardStateService.getCurrentSettings`, the dialog's `setInitialValues` and the editor's `editSelector`. A shallow
copy at any of them let a typed variable name change the state, `applySettings` saw no change and the widgets kept the
old variable until a reload; Cancel kept the typed name. Specs: the in-place case of the view spec, the copy cases of
`entity-selector-editor.component.spec.ts` and `meshboard-settings-dialog.entity-selectors.spec.ts`.

### Settings window size

`MeshBoardViewComponent.openSettings` sizes the window with `meshBoardSettingsWindowSize` (`utils/settings-window-size.ts`):
1000 x 750 (or the stored size), clamped to the viewport by `WindowStateService.resolveWindowSize`, and a minimum of
850 x 550 that never exceeds that clamped size. Kendo renders `minWidth` / `minHeight` as CSS `min-width` / `min-height`,
so a fixed minimum kept the window wider than a 768 px viewport and Save off-screen. `applySettingsWindowBehavior`
(same file) keeps only a size the user dragged: a size that was merely clamped to a small viewport is not reused later.

Inside the window `.tab-content` is the only element that scrolls and pads; tabs and action bar stay fixed. Kendo's tab
panel gets no padding, and the octo-ui theme block `.meshboard-settings-dialog .settings-form` sets colours and fonts
only: overflow or padding there gives every form tab a second scrollbar and a second indent. At a list width of 870 px or
less the variables editor shrinks its name column, and type, value and default take a row
each, value and default with their label above.

---

## Timezone Mode

`MeshBoardConfig.timeZoneMode` (`'local' | 'utc' | <IANA id>`, default `'local'`) is a **board-level** setting that governs BOTH halves of time handling, keeping them consistent:

1. **Filter boundaries** — `MeshBoardStateService.resolveCurrentTimeRange()` passes the mode to shared-ui's `TimeRangeUtils.getTimeRangeFromSelection(selection, showTime, zone)`. In `'local'` mode "Year 2026" spans the local calendar year; in `'utc'` mode it spans the UTC year; with an IANA id (e.g. `'Europe/Vienna'`) it spans that zone's civil year, DST-correctly and independent of the browser (AB#4190).
2. **Datetime display** — every widget formats timestamps through `utils/meshboard-datetime.ts` (`formatInstant` / `formatBoardDate` / `formatBoardDateTime` / `formatTableCellValue`). `timeZoneOption()` maps the mode to the `Intl` `timeZone` option: `'utc'` → `'UTC'`, `'local'` → `undefined` (browser), an IANA id → itself. The table widget attaches `formatTableCellValue` as a per-column `formatter` so raw ISO-8601 archive cells (e.g. `window_start`/`window_end`) render in the board's zone instead of as raw `…Z` strings.
3. **Resolution-aware series queries (AB#4190)** — the line-chart widget forwards the zone to `resolveSeriesQuery` via `MeshBoardStateService.resolveStreamDataTimeZone()` (`'local'` → `undefined`/UTC, `'utc'` → `'UTC'`, IANA → itself). The backend then selects the calendar rollup whose `ReferenceTimeZone` matches, so the civil-day buckets line up with the window computed on the same zone. `FixedSize` (sub-day) rollups are zone-independent.

Why this matters: a local-year filter selects rows whose UTC timestamps fall in the neighbouring calendar year (CET year 2026 starts at `2025-12-31T23:00:00Z`). Formatting display on the same basis as the filter removes that artifact.

> **Naive wire timestamps are UTC (AB#4818).** The wire serializes instants without a zone
> designator (e.g. downsampling bucket timestamps `2026-08-16T10:50:00`), but `new Date(...)`
> parses such strings as browser-LOCAL time — shifting every timestamp by the UTC offset before
> the board's timezone mode is even applied. `toInstant` therefore pins naive ISO date-time
> strings to UTC; every widget that parses a wire timestamp must route through it (never a bare
> `new Date(...)`).

Consumers read the mode reactively via `MeshBoardStateService.timeZoneMode()` (a computed signal). The setting is edited in the Settings dialog's *Time Filter* tab — Local / UTC / **Specific time zone** (a curated IANA dropdown; any IANA id is accepted) — and persisted in the description blob (any non-default value, i.e. `'utc'` or an IANA id, is written; on load any non-`'local'` string is accepted). Changing it recomputes the active range and refreshes widgets (`MeshBoardViewComponent.reapplyTimeFilterRange()`).

---

## Utility Functions

Pure functions for data transformation (in `utils/widget-data-utils.ts`):

```typescript
import {
  sanitizeFieldName,
  parseNumericValue,
  extractAggregationValue,
  extractGroupedAggregationValue,
  processStaticSeriesData,
  processDynamicSeriesData,
  processPieChartData
} from '@meshmakers/octo-meshboard';

// Sanitize GraphQL attribute paths (dots -> underscores)
sanitizeFieldName('entity.attribute'); // 'entity_attribute'

// Parse numeric values safely
parseNumericValue('42.5'); // 42.5
parseNumericValue(null);   // 0

// Extract values from query results
const value = extractAggregationValue(queryResult, 'sum_revenue');
const groupedValue = extractGroupedAggregationValue(queryResult, 'category', 'A', 'value');

// Process chart data
const barData = processStaticSeriesData(rows, 'month', [
  { field: 'revenue', name: 'Revenue' },
  { field: 'cost', name: 'Cost' }
]);

const pieData = processPieChartData(rows, 'category', 'value');
```

### Cell → field resolution (`matchesAttributePath` vs `findCellForField`)

`matchesAttributePath(cellPath, configField)` answers "could this cell belong to
this field?" — an exact `sanitizeFieldName` match, plus a **loose** canonical
fallback that strips the aggregation suffix off the *cell* (so a legacy config
saved as the bare CK path, e.g. `amount_value`, still matches the wire-form
aggregation cell `amountvalue_sum`).

That loose fallback is intentionally ambiguous: in a grouping-aggregation result
the group-by cell (`state`) coexists with an aggregation cell over the same
attribute (`state_count`), and a bare category config `state` loose-matches
**both**. An extraction loop that assigns on every match let the later
`state_count` cell overwrite the category with the raw count — the pie/bar legend
then showed the count instead of the enum label (**AB#4293**).

**Rule:** when reducing a row's cells to one value per config field, resolve each
field with `findCellForField(cells, configField)` — it prefers an exact
`sanitizeFieldName` match and only falls back to the loose match when no exact
cell exists. Do **not** hand-roll a `for cell … if matchesAttributePath(…)` loop
that writes the category/value on each hit; that reintroduces the AB#4293
overwrite. `processPieChartData` / `processStaticSeriesData` /
`processDynamicSeriesData` / `extractAggregationValue` /
`extractGroupedAggregationValue` and the pie-/bar-chart widget components all use
`findCellForField`. (The line-chart / heatmap widgets keep their own loops on
purpose: their category is a timestamp, and line-chart downsampling maps one
config value field onto *several* cells `<field>_min/_max/_avg`, which a
single-cell resolver would collapse.)

---

## Chart value labels (`categoryLabels` / `seriesLabels`, AB#7235)

A chart that groups by a code shows a configured name instead (`ChartValueLabels`, a flat `Record<string, string>`; a configured name may also be a per-language map, see *Other widget texts per language*,
from the raw value to the text). Pie: `categoryLabels`; bar: `categoryLabels` and `seriesLabels`; line: `seriesLabels`.
The names live in the widget `Config`, so every host renders the same. User-facing description: README, *Chart value labels*.

| Piece | Where |
|---|---|
| Config type | `ChartValueLabels` and the three keys in `models/meshboard.models.ts` |
| Pure helpers | `utils/chart-value-labels.ts`: `normalizeChartValueLabels`, `configuredValueLabel` (own keys only), `seriesLabelsByRawValue` (distinct names), editor rows `toValueLabelRows` / `fromValueLabelRows` / `duplicateValueLabelValues` |
| Dialog editor | `components/value-labels-editor` (`mm-value-labels-editor`, `[(rows)]`), a *Category Names* / *Series Names* section of the pie, bar (series names in dynamic mode) and line dialogs |
| Persistence | `default-widget-registrations.ts`: `chartValueLabelsConfig` writes a key only when the map has a usable entry (pie: inside `pieChartPresentationConfig` / `readPieChartPresentationConfig`); load goes through `normalizeChartValueLabels` |

Rules that keep it safe to extend:

- **Rename at the very end.** Maps, grouping, `excludedSeriesGroupValues`, thresholds and unit lookups stay on the raw
  value; only the text handed to the chart is replaced. Bar dynamic mode keys its category map by the formatted raw
  category and swaps in the name last, so two raw categories with one name stay two categories (multi-source: the name is
  applied before `uniqueLabels`, so repeated names become `Name`, `Name (2)` and `tooltipRows` finds each category).
- **Precedence:** widget entry for the exact raw value, then the host `MESHBOARD_LABEL_RESOLVER` (only the pie chart
  calls it), then today's text. The pie's `categoryColors` fallback lookup by label still uses the host label, never
  the configured name (`toItem`).
- **Series are keyed by name** (`track series.name`): `seriesLabelsByRawValue` shows a shared name as `Name (raw)`.
  The line chart looks the tooltip unit up by the shown name, so its unit map is rebuilt under the names.
- **Only the primary query's grouped series are renamed** (`withSeriesLabels` on the primary source of the
  multi-source path; the single-query path applies `seriesLabelsByRawValue` inline). Additional series, static value-field series
  and formula series keep their own names.
- **A new config property needs the registration edits** (`getInitialConfig`, `applyConfigResult`, `toPersistedConfig`,
  `fromPersistedConfig`); `toPersistedConfig` writes an explicit list, so a property missing there is dropped on the
  first dialog save.
- **Editor rows:** unfinished rows (no value or no name) are skipped before the map is built, so a half-typed duplicate
  never replaces the name of a complete row. Kendo textboxes carry their `aria-label` through `inputAttributes` (the
  host element is not the input).

Specs: `utils/chart-value-labels.spec.ts`, `components/value-labels-editor/value-labels-editor.component.spec.ts`,
`widgets/{pie,bar,line}-chart-widget/*.value-labels.spec.ts` (names, fallback, precedence, raw grouping, display only,
multi-source), `widgets/chart-config-dialogs.value-labels.spec.ts` (editor driven through the rendered dialogs),
`registrations/default-widget-registrations.chart-value-labels.spec.ts` (save / reload, dialog round trip, legacy boards).

---

## Line-chart resolution-aware fan-out

A `resolutionAware` stream-data line chart resolves the best archive/rollup for the visible window
+ target point count (`QueryExecutorService.resolveSeriesQuery`), then downsamples the sources
against it. Two fan-out shapes (`line-chart-widget.component.ts`):

> **Source scope (AB#4818).** The transient downsampling path bypasses the persisted query
> execution, so the widget must re-apply the query's `System/StreamDataQuery.RtIds` pin itself:
> `fetchQueryArchive` reads the pin from the runtime entity (`runtime.systemSimpleSdQuery.rtIds`)
> alongside the archive metadata, and `loadResolutionAware` scopes with
> `selector rtIds (if any) ?? persisted pin ?? no scope`. Without this, a pinned single-series
> widget silently averages every entity captured by the archive. An active entity-selector
> binding still overrides the pin (the documented `streamDataArgs.rtIds` override semantics).

| `PersistentQueryDataSource` flag | Fan-out | One line per … |
|---|---|---|
| default | `loadPerRtIdRows` — one downsampling call per source rtId | source rtId (labeled from its `seriesGroupField` attribute) |
| `aggregateSeriesByGroup: true` | `loadGroupAggregatedRows` — one call per distinct `seriesGroupField` value, passing the whole group's rtIds | group value (server-side reduced over the group) |

**Why the group mode exists.** When several sources share one `seriesGroupField` value, the default
fan-out produces one line per source, and the widget's client-side grouping then collapses same-group
lines last-write-wins — each line reflects one arbitrary source, not the combined value. Group mode
buckets the source **entities** by their `seriesGroupField` attribute first (via
`QueryExecutorService.fetchEntityGroupsWithInfo`, canonical field match, population capped at 5000;
the read pages with `first` ≤ `QUERY_PAGE_LIMIT` (1000, the asset repository's page-size guard, AB#8907),
cursor `after`, sorted by rtId; an entity-selector scope is applied server-side as `rtId IN` field filters in
blocks of at most 1000 ids, so the cap counts scoped entities only; a capped read logs a warning and the
chart shows the board author an `incomplete` source hint, message `groupSourceIncomplete`) and runs one downsampling call per group. The transient
downsampling groups only by time bin, so it reduces (per `requiredAggregation`) over every member —
one aggregate line per group value. The grouping comes from the source entities' attributes because a
rollup archive does not carry the `seriesGroupField` column.

> **Concurrency, point cap and per-series errors (AB#8994).** Every `downsampleByArchive` call of the widget
> goes through one `ConcurrencyLimiter` (`utils/concurrency-limiter.ts`) per widget instance, limit
> `MAX_CONCURRENT_DOWNSAMPLING` (3): both fan-outs, the resolution-aware query series of the multi-source path
> and their carry-forward look-backs. Requests in flight count until they settle, so overlapping loads never
> exceed the limit. Each `loadData` (and `ngOnDestroy`) increments `loadGeneration` and calls `cancelQueued()`
> (queued requests reject with `QueuedTaskCancelledError`); `downsampleLimited(params, generation)` refuses a
> request of a stale generation before queueing it and again when its slot comes up, so a load superseded
> while it was still preparing sends nothing; a load whose generation is no longer current applies nothing,
> not even its error. The FE-2 resize check compares `lastRequested.plain` with `computeDownsampleLimit()`
> and `lastRequested.resolution` with `resolutionTargetPoints()`, so the cap does not cause reloads; both
> counts are taken once before the first request of a load (the multi-source path passes the target into
> `prepareSource`), so a width change during the load is still caught. In the multi-source path a source
> with partly failed series counts as loaded; when every source rejects, the widget shows its error state. The fan-outs return `{ rows, failures }` through `fanOut`: a failed call becomes a hint
> (`kind: 'error'`, text `Could not load <label>: timeout | request failed`, `title` = error message), the
> others render; only when every call fails does it throw (widget error state). The resolver's target point
> count is `resolutionTargetPoints()` = `min(MAX_DOWNSAMPLE_POINTS (500), computeDownsampleLimit())` so a 7-day
> window over a 15-min archive (672 points) always resolves to the hourly rollup; `computeDownsampleLimit()`
> itself (plain downsampling, multi-source common bucket count before the rung lowers it) keeps its 4000 cap,
> because without a rollup choice the cap would only cost detail. A fixed bucket size keeps its count on both.
> Specs: `utils/concurrency-limiter.spec.ts`, `line-chart-widget.concurrency.spec.ts`.

> **Coverage signal (AB#5157).** `SeriesResolutionResult.signal = CoverageLimited` means the
> resolver's coverage filter skipped a finer rung because it holds no measured data over the
> requested window, and `finerRungAvailableFrom` says from when that rung could serve. The widget
> renders it as its own `⚠ no history` badge, checked **before** `ResolutionLimited` in both the
> `resolutionHint` and `resolutionExplanation` switches, and deliberately **not** subject to the
> `RESOLUTION_LIMIT_WARN_PX` density suppression: a dense-looking coarse line is still the wrong
> answer to "where is my history?", so the badge always shows. The badge title names the available-
> from date (formatted in the board's timezone), falling back to the backend diagnostic.

The mechanism is domain-neutral: it groups by whatever `seriesGroupField` / `requiredAggregation`
the widget is configured with. Only meaningful with `resolutionAware`; stream-data only.

**Excluded series group values (AB#8128).** `LineChartWidgetConfig.excludedSeriesGroupValues` (raw
`seriesGroupField` values, exact match on the stored value) is applied where the groups are formed, so on the fan-out paths an
excluded value is never queried (plain grouping drops the rows its query returns before grouping) — a widget row filter on the group column cannot do that, because rollups
have no such column ("Invalid column paths"). Per mode:

| Mode | Where | Effect |
|---|---|---|
| `aggregateSeriesByGroup` | `loadGroupAggregatedRows` | excluded entries of the `fetchEntityGroups` map are dropped before the per-group calls; no group resolved at all → the merged call as without the key (the exclusion matches nothing); groups resolved but all excluded → no call, no data |
| default, scoped | `loadPerRtIdRows` | sources whose `fetchSeriesLabels` label is excluded are not downsampled |
| default, unscoped | `loadPerRtIdRows` | without exclusions one merged call over the whole archive as before, no entity read; with exclusions the entities are read (`fetchEntityGroups`, capped at 5000): no fetched group value is excluded → the same merged call over the whole archive; an excluded value occurs → the one merged call is scoped to the entities of the other values, so entities without a group value and entities beyond the `fetchEntityGroups` cap drop out too (none left → no call) |
| plain grouping, primary query of the multi-source path | `loadData` / `fetchSource` | `withoutExcludedSeriesGroups` drops the rows before `processData` / `primaryRowsToSeries` |

The resolution-aware rows need the CK type of the query archive (`fetchQueryArchive().ckTypeId`): without it
the unscoped merged call runs without the exclusion and scoped sources are labelled, and so matched, by rtId.

Applies to the primary data source only (multi-source path included); additional series are untouched.

Dialog: *Field Mapping → Excluded series* (`kendo-multiselect` with `allowCustom`), shown only while
`seriesGroupField` is set. `loadSeriesGroupValues` offers, for a stream-data query, the keys of
`fetchEntityGroups` on the archive's CK type, for a runtime query the `distinctSeriesGroupValues` of one query
run; if that load fails, a hint asks to type the value. Changing the query clears the list; the author's change of
the group field (`onSeriesGroupFieldChange`) clears it too and reloads the offered values, while opening a saved
config keeps it. A load overtaken by a newer field change or by another query (each load takes a token, `seriesGroupValuesLoadToken`; choosing a query and every group-field change take a new one, so an earlier load of the same field after A → B → A is overtaken too) neither sets the values, nor shows the failure hint, nor ends the loading state; choosing another query ends the loading state itself. Specs: `line-chart-widget.excluded-series.spec.ts`,
`default-widget-registrations.line-chart-excluded-series.spec.ts`, `line-chart-config-dialog.excluded-series.spec.ts`.

---

## Line chart: series from several queries on one time grid (AB#7951)

A line / area chart can plot series from more than its primary query: `additionalSeries`
(wireframe agreed in AB#7951). Helpers: `utils/time-grid-alignment.ts` (`alignOnTimeGrid`,
`bucketStepMs`), `widgets/line-chart-widget/line-chart-multi-source.ts` (rows → series, labels,
row validation), editor `mm-line-chart-series-editor`.

**Series model.** `LineChartSeriesDefinition` is a union discriminated by `kind`. Today only
`LineChartQuerySeries` (`kind: 'query'`) and, since AB#7952, `LineChartFormulaSeries` (`kind: 'formula'`, see
*Line chart: formula series* below). Query series: `key` (letters, digits, `_`, not starting with a digit,
unique; formula series of AB#7952 reference it), optional `label` (legend; the key when empty), its own
`PersistentQueryDataSource` (stream-data query, `entitySelectorId`, `ignoreTimeFilter`,
`resolutionAware` + `requiredAggregation`; `aggregateSeriesByGroup` is ignored — one source is one
series) and `valueField`. The primary data source and its field mapping stay exactly as before; its
series come first, then `additionalSeries` in their order (legend and stacking order). AB#7953 reuses
the editor for the bar chart with category instead of time alignment (`alignment="category"`).

**Loading (`loadMultiSource`, when at least one complete query or formula series exists):**

1. Scope per source (`resolveStreamDataScope` with the source's own selector): any `pending` → the
   widget stays loading and sends no query; `empty` → no series for that source and a
   `No data for <source>` hint.
2. Resolution-aware sources resolve their rung (`resolveSeriesQuery` with the source's `valueField`).
3. **Common bucket count** = min(pixel target, every resolved `points`) — the coarsest effective
   bucket. Every source is downsampled with this count over the same window (plain sources through
   the persisted query with `queryMode: DOWNSAMPLING`, resolution-aware query series with ONE
   `downsampleByArchive` call over their whole scope, the resolution-aware primary with its usual
   per-rtId / per-group fan-out), so all sources get the same bucket width.
4. All sources load in parallel (`Promise.allSettled`): a failing source gives an error hint
   `<source>: Failed to load data (<message>)` and the other series render.
5. `alignOnTimeGrid` builds the shared categories.

**Alignment rule.** A source's step is its most frequent distance between consecutive bucket
instants (gaps do not change it; a source needs 3 instants to count). The coarsest step is the grid,
its source the reference (primary first on a tie). Fixed grids up to one hour: every instant must be a
whole number of steps from the reference anchor; missing grid instants between the first and the last
are filled in. Calendar grids (longer steps): no instant may lie strictly inside a reference bucket;
no fill-in (DST days are 23 / 25 h). A source that breaks the rule is left out with the hint
`<source>: its buckets do not match the chart's time grid and are not shown` — never plotted shifted.
Categories are keyed by instant (epoch ms); a repeated wall-clock label (the doubled hour of a DST
fall-back day) gets ` (2)`, so 2026-10-25 shows 100 quarter hours.

**Gap rule.** A bucket a source has no data for is `null`. A stacked or multi-source chart binds
Kendo `missingValues: 'gap'` explicitly (Kendo's default is `'zero'` for area / stacked series and
`'interpolate'` for lines), so a gap is never drawn, stacked or bridged as a value. Single-query
unstacked charts bind exactly Kendo's defaults and render as before. Rows of one query series in one
bucket (several source entities) are summed; all-null stays null.

**Other rules.** Widget `filters` apply to the primary query only. A multi-source chart has one value
axis (per-unit axes stay a single-query feature; units still show in the tooltip) and no min/max
bands. `stacked` only affects area charts. The data badge counts the rows of all sources. Without a
time range nothing can be downsampled; raw rows are aligned by their timestamps and usually do not sit
on a common grid — give multi-source charts a time filter.

**Persistence.** `additionalSeries` and `stacked` are written only when set
(`toPersistedConfig`), so a single-query chart encodes byte-identically; on load, entries without a
known `kind` or query are dropped (a newer library may store formula series). The dialog shows the
Series section only for a stream-data primary query.

**Primary field mapping of a stream-data query (AB#8069).** Stream-data rows carry `timestamp` and `rtId` as row
properties, not as columns, so `fetchStreamDataColumns` does not list them. The dialog adds both in front of the
columns (`utils/stream-data-row-fields.ts` `withStreamDataRowFields`, skipped when the query has such a column), and
the widget falls back to the row property when no cell of that name exists (`streamDataRowFieldValue` in
`processData` and `primaryRowsToSeries`/`rowInstant`). `categoryField: timestamp` + `seriesGroupField: rtId` = one
line per source entity. Spec: `line-chart-widget.stream-data-row-fields.spec.ts`.

**Query picker of a series row** (`acceptFamilies: ['streamData']`): autocomplete and "Browse Queries"
dialog both classify a query by the query entity's own `ckTypeId` (`System/SimpleSdQuery`, …), so both
data sources must map it (`persistent-query-data-sources.spec.ts`; the dialog dropped it until the AB#7951
reopen). The value-field picker offers the column types as the backend reports them; stream-data queries
whose stored column paths are not camelCase came back as STRING until AB#8030 (backend), and the dialog
deliberately does not guess a type.

Specs: `utils/time-grid-alignment.spec.ts` (rungs, anchors, gaps, fill-in, DST quarter hours and
days), `line-chart-multi-source.spec.ts`, `line-chart-widget.multi-source.spec.ts` (three archives,
common bucket count incl. resolution-aware, failing / empty / pending / misaligned source, reload on
time filter and selector change, DST fixture, stacking, single-query regression),
`line-chart-series-editor.component.spec.ts` (add / remove / reorder with focus, validation, wrap),
`line-chart-config-dialog.series.spec.ts`, `registrations/default-widget-registrations.line-chart-series.spec.ts`
(round trip, byte-identical legacy configs).

---

## Line chart: formula series (AB#7952)

A formula series is computed per time bucket from other series of the same chart — no extra query.
EnergyIQ daily profile (AB#7944): operands as hidden query series, the split as stacked formula series,
PV of the primary query as a line over the stack:

```
additionalSeries:
  { kind: 'query', key: 'pv', …, visible: false }            // also gridImport, gridExport, batteryCharge, batteryDischarge
  { kind: 'formula', key: 'consumption', visible: false,
    formula: '${pv} + ${gridImport} - ${gridExport} - ${batteryCharge} + ${batteryDischarge}' }
  { kind: 'formula', key: 'pvDirect', label: 'PV direct',
    formula: 'min(${pv} - ${gridExport} - ${batteryCharge}, ${consumption})' }
  { kind: 'formula', key: 'battery', formula: '${batteryDischarge}' }
  { kind: 'formula', key: 'grid', formula: '${gridImport}' }
stacked: true, chartType: 'area', primarySeries: { stacked: false }
```

- **Engine:** `utils/meshboard-series-formula.ts` on top of `meshboard-formula.ts` (`${key}` operands rewritten
  by `rewriteFormula`, evaluated by `ExpressionEvaluatorService`, expr-eval) — the same syntax and evaluator as
  the KPI / gauge formula mode, no second expression engine. Pure functions on value arrays, so the bar chart
  (AB#7953, categories instead of buckets) reuses them: `evaluateSeriesFormulas`, `orderSeriesFormulas`
  (Kahn, stable; `cyclic` names the series of a cycle), `validateSeriesFormulas` (`validateFormula` with all
  series keys as names, then cycles: *Circular reference between series: a, b*).
- **Operands:** the keys of the other additional series (query or formula, a formula may use another formula).
  The primary query's series are **not** operands: their names are `seriesGroupField` values known only at run
  time, so the dialog could not validate them. Configure every operand as a query series (hidden if needed).
- **Gap rule:** a bucket in which any operand is `null`, or whose result is not a finite number (division by
  zero, boolean/string result, evaluation error), is `null` — a gap, never 0. The aligned operands come from
  `alignOnTimeGrid(...).series`, so hidden operands are aligned like every other series. The multi-source
  tooltip lists every drawn series and shows `–` for a gap (`tooltipRows`).
- **What goes wrong visibly:** an operand source that failed or is misaligned → hint
  `<series>: depends on <source>, which failed` (`… which is not on the chart's time grid`), transitive through
  other formulas, only for visible formula series; a visible formula series without any valid bucket keeps its
  legend entry as `<label> (no data)`. A formula in a cycle or with an unknown key cannot be saved; at run time
  it is all gaps.
- **Display options** (`LineChartSeriesDisplayOptions`, on every additional series and as
  `primarySeries` for the primary query's series): `visible: false` = not drawn, not in the legend, still an
  operand; `stacked: false` = in a stacked area chart drawn as a line over the stack (`composeChartSeries`
  in `line-chart-multi-source.ts` moves such series behind the stacked ones so Kendo draws them on top). Both
  default to `true` and are stored only as `false`. Line charts ignore `stacked`.
- **Editor:** "Add formula series" rows in `mm-line-chart-series-editor` with the shared formula field (other
  rows' keys as insert buttons, no preview); Visible / Stacked checkboxes per row and on the primary row
  (Stacked enabled only for a stacked area chart). Syntax / unknown-key messages are shown by the field, the
  row repeats only key and cycle messages. The dialog's Save uses `querySeriesErrors(series, evaluator)`.
- **Persistence:** formula series are kept on load when they have a string `key` and `formula`; `primarySeries`
  is written only when non-default. A library version before AB#7952 drops formula series on load and ignores
  the display options — saving the board there loses the formulas (release note in the CHANGELOG).
- **Not verified visually yet:** Kendo's stacked area with `missingValues: 'gap'` at a gap in a lower series
  (handover point 7 of AB#7951) — check on test-2 with AB#7944.

Specs: `utils/meshboard-series-formula.spec.ts` (5-series fixture, every bucket, gaps, non-finite, cycles,
order, validation), `line-chart-widget.formula-series.spec.ts` (daily profile: every bucket, hidden operands,
stacked vs line, tooltip `–`, failed operand hint, no-data legend, time filter without extra query, hidden
primary), `line-chart-series-editor.formula.spec.ts`, `line-chart-config-dialog.series.spec.ts`,
`registrations/default-widget-registrations.line-chart-series.spec.ts` (round trip, byte-identical AB#7951
and legacy configs, unknown kinds dropped).

---

## Bar chart: series from several queries and formula series per category (AB#7953)

A bar chart (column, bar, stacked, 100 % stacked) can draw series from more than its primary query plus
formula series over them, matched **per category value** (wireframe section 4, agreed in AB#7951). EnergyIQ
daily values (AB#7945), one group per day:

```
categoryField: day, series: [importEnergy, exportEnergy]           // primary query: grid per day
additionalSeries:
  { kind: 'query', key: 'pv', label: 'PV', categoryField: 'timestamp', valueField: 'energy', dataSource: { … entitySelectorId: 'pv' } }
  { kind: 'query', key: 'gridImport', categoryField: 'day', valueField: 'importEnergy', visible: false, dataSource: <grid query> }
  { kind: 'query', key: 'gridExport', …, visible: false }           // also batteryCharge, batteryDischarge
  { kind: 'formula', key: 'consumption', label: 'Consumption',
    formula: '${pv} + ${gridImport} - ${gridExport} + ${batteryDischarge} - ${batteryCharge}' }
```

- **Model:** `additionalSeries: BarChartSeriesDefinition[]` (= `LineChartSeriesDefinition`), query series with
  their own `categoryField` (column whose value is the category of a row; `timestamp` falls back to the row
  property of a stream-data row), `primarySeries: { visible: false }`. `stacked` is ignored — the chart type stacks.
  As in the line chart, the primary query's series are **not** formula operands; configure operands as query series
  (hidden if needed, the same query may serve several).
- **Path:** `hasAdditionalSeries()` (a complete query series with category field, or a formula series) switches
  the widget to `loadMultiSource`; otherwise the single-query code runs unchanged.
- **Loading:** scope per source (`resolveStreamDataScope` with its own selector; any `pending` → loading and no
  query, `empty` → "No data for <source>"); all sources in parallel (`Promise.allSettled`), widget `filters` only on
  the primary query, a failing source gives `<source>: Failed to load data (<message>)` and the others render
  (also when the primary fails).
- **Alignment** (`widgets/bar-chart-widget/bar-chart-multi-source.ts`, pure): `categoryOf` keys date-times by
  instant (`t:<ms>`, naive ISO = UTC) and other values by text; the primary is grouped exactly like the single-query
  chart (static: missing cell 0, dynamic: missing combination 0, later row wins); query series sum several rows of one
  category (all-null stays null). `alignOnCategories`: union of categories in first-appearance order (primary first),
  sorted chronologically when every category is a date-time; a category a source lacks is `null` = no bar.
- **valueScale** is applied to every source value before formulas see them (multi-source path only; the single-query
  static chart still ignores it, AB#7923).
- **Formulas, visibility, hints:** `composeChartSeries` of `line-chart-multi-source.ts` with `stackedChart: false` —
  the same evaluation (`evaluateSeriesFormulas`, gap rule), hidden series, "depends on <source>, which failed" and
  " (no data)" as the line chart. The multi-source chart uses a shared tooltip (`tooltipRows`, "–" for no bar).
- **Labels:** date-time categories show as `dd.MM.yyyy` when each category is a different day, else date and time;
  repeated labels get ` (2)`. Static series keep their configured colour; other series use the Kendo palette;
  colour thresholds apply to every series.
- **Editor:** the bar chart dialog shows the Series section for a stream-data primary query with
  `mm-line-chart-series-editor alignment="category"`: per query row Category field (before Value field, preset from the
  primary category field or `timestamp` when the query has the column), no Resolution-aware, no Stacked; Visible per
  row and on the primary row. Save uses `querySeriesErrors(series, evaluator, { requireCategoryField: true })`.
- **Persistence:** `additionalSeries` / `primarySeries` are written only when set; on load the line chart rules apply
  (unknown kinds dropped) and only `visible: false` of the primary options is kept. Existing bar charts encode
  byte-identically.

Specs: `bar-chart-multi-source.spec.ts`, `bar-chart-widget.multi-source.spec.ts` (daily fixture: alignment, no 0
bar, formula per category, tooltip `–`, hidden operands and primary, valueScale before formulas, all six chart types,
failing source and failing primary, pending / empty / scoped selectors; static and dynamic single-query regression),
`line-chart-series-editor.category.spec.ts`, `bar-chart-config-dialog.series.spec.ts`,
`registrations/default-widget-registrations.bar-chart-series.spec.ts`.

---

## Line and bar chart: per-series options and fixed bucket size (AB#8046)

Options of every additional series (and of `primarySeries`) on `LineChartSeriesDisplayOptions`, all omitted when
default. Pure helpers in `utils/series-options.ts` (`fillMissingValues`, `snapWindowToBuckets`, `fixedGridInstants`,
`alignOnFixedGrid`, `lastValue`); applied by `composeChartSeries` (`line-chart-multi-source.ts`) for both charts.
Editor: wireframe section 6 of the AB#7951 series-editor wireframe (Display line per row).

| Option | Applies to | Effect |
|---|---|---|
| `missingValues: 'zero'` | query series, primary | empty bucket / category → 0; a query series without data (empty selector scope, no rows) → all zeros, no "No data" hint |
| `missingValues: 'carryForward'` | query series, primary | empty bucket → last value of the series (step / LOCF for on-change signals); line chart query series: start value from the look-back |
| `carryForwardLookbackMinutes` | line chart, with `carryForward` | look-back before the window (default `DEFAULT_CARRY_FORWARD_LOOKBACK_MINUTES` = 1440, 0 = none) |
| `color` | every series except the primary | `resolveChartColor` (CSS colour, `--var`, `var(--x, fallback)`, status name); unresolvable = palette |
| `dashType` | series drawn as a line: line chart, `stacked: false` series of a stacked area chart, bar chart `asLine` | `'solid'` (default) / `'dash'` / `'dot'`; Kendo has no dash style for area series |
| `asLine`, `secondaryAxis` | bar chart, column types | draw over the columns as a line, optionally on a second value axis on the right (`axisCrossingValue [0, max]`); ignored for horizontal bars (Kendo cannot mix them) |

Rules:

- **Order in `composeChartSeries`:** fill first, then formulas — filled values are the operands (e.g. Fusch without
  battery: `charge`/`discharge` with `zero` make `battery = ${discharge}` 0 and `pvDirect = max(0, ${pv} - ${export} - ${charge})`
  defined, so PV direct + battery + grid = consumption).
- **Never invent the future:** buckets / categories whose instant is after `Date.now()` stay `null` (a "today"
  window ends at midnight). Categories that are no date-time are filled throughout.
- **Never hide a failure:** a failed or misaligned source is not turned into zeros; dependent formulas show
  "depends on <source>, which failed".
- **Look-back (line chart, `carryForward` query series):** one extra request per series over
  `[from - n × bucket, from)` with the chart's bucket width (`n = ceil(lookback / bucket)`, max 4000), same scope and
  routing as the series (resolution-aware: the same resolved archive); the last non-null bucket is the seed. A
  failed look-back only means no seed (console warning). The primary series carries within the window only.
- **Fixed bucket size** `LineChartWidgetConfig.bucketMinutes` (`LINE_CHART_BUCKET_MINUTES`: 1, 5, 10, 15, 30, 60 — all
  divide one hour, so bucket starts stay wall-clock multiples across DST): `snapWindowToBuckets` floors `from` and
  ceils `to` in the board's time zone (`getZonedDateParts`; half-hour zones align hour buckets at :30 UTC), every source
  gets `limit = count` over the snapped window (single-query and multi-source path, resolution-aware `targetPoints`
  too), and the multi-source grid is every bucket of the window (`alignOnFixedGrid`: a point goes into the bucket that
  contains it, finer points are averaged, no source is "misaligned"). 2026-10-25 Europe/Vienna = 100 quarter hours.
  Sources with `ignoreTimeFilter` or a chart without time range keep the data-derived grid. The resize re-query is a
  no-op (the count does not depend on the width).
  Backend limits: a resolution-aware source whose coarsest rung is coarser than the bucket fills only every n-th bucket;
  a raw archive with fewer distinct timestamps than buckets is clamped (`DownsamplingBinQuantizer.Quantize`, AB#4246)
  and fills only the buckets its bins start in — combine with `carryForward` for on-change signals.
- **Multi-source path only:** the series options are applied by `composeChartSeries`, i.e. when the chart has at
  least one complete additional series. A single-query chart ignores `primarySeries` (as for `visible`/`stacked`);
  `bucketMinutes` works in both paths.
- **Hints of hidden series:** `isSourceHintShown` — no "No data", error or misaligned hint for a hidden source
  (`visible: false`, primary via `primarySeries.visible`) and no "No data" for a `zero` source. Failures of hidden
  operands surface only through the dependent formula series.
- **Persistence:** series entries are stored as they are, so the series options round-trip; `primarySeries` keeps
  `visible`/`stacked` (only `false`), `missingValues` (not `gap`), `carryForwardLookbackMinutes` (with `carryForward`),
  `dashType` (not `solid`) — the bar chart only `visible` and `missingValues`; `bucketMinutes` only when supported.
  Charts without the options encode byte-identically.

Specs: `utils/series-options.spec.ts` (fill modes, on-change fixture, future, snapping incl. DST and half-hour zones,
fixed grid), `line-chart-widget.series-options.spec.ts` (Fusch zero, failed zero source, carryForward with look-back
request, future, fixed buckets single / multi, colour / dash, hidden primary hints),
`bar-chart-widget.series-options.spec.ts`, `line-chart-series-editor.options.spec.ts`,
`line-chart-config-dialog.series.spec.ts` (Bucket size), `registrations/default-widget-registrations.series-options.spec.ts`.

---

## Testing

### Test Structure

Tests run on Vitest with Angular TestBed. Mock services appropriately:

```typescript
import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';

describe('MeshBoardStateService', () => {
  let service: MeshBoardStateService;
  let persistenceServiceMock: MockedObject<MeshBoardPersistenceService>;

  beforeEach(() => {
    // A bare object literal is a subset of the class, so cast it — never try to
    // satisfy MockedObject<T> member by member (classes have private fields).
    persistenceServiceMock = {
      getMeshBoards: vi.fn().mockName('getMeshBoards'),
      getMeshBoardWithWidgets: vi.fn().mockName('getMeshBoardWithWidgets'),
      createMeshBoard: vi.fn().mockName('createMeshBoard')
    } as unknown as MockedObject<MeshBoardPersistenceService>;

    TestBed.configureTestingModule({
      providers: [
        MeshBoardStateService,
        { provide: MeshBoardPersistenceService, useValue: persistenceServiceMock },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn() } }
      ]
    });

    service = TestBed.inject(MeshBoardStateService);
  });
});
```

Always configure a return value on a mock: unlike Jasmine's `spyOn`, a bare `vi.spyOn`
calls the original implementation through.

### Running Tests

```bash
# Run all octo-meshboard tests (Vitest on jsdom, no browser needed)
npm run test:octo-meshboard

# Run a single spec (path relative to the workspace root)
ng test @meshmakers/octo-meshboard --watch=false --include=projects/meshmakers/octo-meshboard/src/lib/services/meshboard-grid.service.spec.ts

# Run with coverage
ng test @meshmakers/octo-meshboard --watch=false --coverage
```

### Test Coverage

Current test files:
- `meshboard-grid.service.spec.ts` - Grid collision detection (39 tests)
- `meshboard-variable.service.spec.ts` - Variable resolution (67 tests)
- `meshboard-state.service.spec.ts` - State management (includes entity selector management, stream-data time-arg binding and the scope states of AB#7721)
- `meshboard-view.host-time-range.spec.ts` / `host-time-range.spec.ts` - Host-set period and hidden picker (AB#7582): exact instants under process TZ UTC and America/New_York, host wins over tf_*/stored selection, one reload per change, invalid range, disabled filter, destroy during load, owner-aware clearing, `ignoreTimeFilter` not blanked, stale tf_*; parser: RFC 3339 only, calendar-invalid dates and times rejected
- `meshboard-view.shared-time-range.spec.ts` - Time range shared across boards: preselected on the next board over its default and stored selection, change and reset on any board update it, `tf_*` link counts and wins, host period wins, the picker's start emission on a board without selection is not shared, in-view board switch (own `tf_*` not shared, new board's own range shown), picker without the type keeps its own, negative control (AB#9737)
- `meshboard-view.entity-selector-scope.spec.ts` - View scope resolution: empty / failed / pending / unscoped picks, URL picks, stale resolutions, clear (AB#7721)
- `meshboard-view.entity-selector-follow.spec.ts` - Leader/follower selectors: follower scope and variables from the leader's pick, two target types, pending, empty, own default, clear, URL restore/write, no picker, unknown leader, stale picks (AB#7722)
- `utils/entity-selector-follow.spec.ts` - Leader resolution, followers, toolbar visibility, editor validation messages (AB#7722)
- `meshboard-persistence.entity-selector-follow.spec.ts` - `followsSelectorId` save/reload and export/import round trip; a pre-AB#7722 description imports and re-encodes byte-identically (AB#7722)
- `entity-selector-editor.component.spec.ts` - Editor "Follows" option: leader list, CK type fixing, validation, list badges, removal confirmation (AB#7722); child scope hop list save forms and validation (AB#7723)
- `utils/entity-selector-scope-path.spec.ts` - Child scope plan, editor mapping, validation, hop-by-hop resolution (AB#7723)
- `meshboard-view.entity-selector-multihop.spec.ts` - Two/three-hop resolution with duplicates, empty and failed hops, invalid path, pending, stale picks, followers, pre-AB#7723 one-hop board (AB#7723)
- `meshboard-persistence.entity-selector-multihop.spec.ts` - `path` save/reload and export/import; a pre-AB#7723 description imports and re-encodes byte-identically (AB#7723)
- `utils/entity-selector-scope-source.spec.ts` - Scope source resolution and every invalid case, dependents, picker states, texts, query wrappers (AB#7915)
- `entity-selector-toolbar.scope-source.spec.ts` - Dependent picker: `rtId IN` on dropdown and dialog, AND with filter rows and search, one hop, no leader pick, pending (no query until settled), empty / failed / invalid texts, leader change, unscoped selectors unchanged (AB#7915)
- `meshboard-view.entity-selector-scope-source.spec.ts` - Picker scope resolution: three batched hops with duplicates, one hop, pending, empty, failed hop, invalid configurations (one warning each), stale leader pick, clear, URL pick on load (AB#7915)
- `meshboard-view.entity-selector-dependent-pick.spec.ts` - Dependent pick lifecycle: keep / default / none on a leader change, pending and exactly one query per bound widget, no pick while the leader has one (no query, notice), persisted scope without leader pick, empty and failed picker scope, leader cleared, URL and route-data validation with `replaceUrl`, host API, two quick leader changes (AB#7916)
- `meshboard-persistence.entity-selector-scope-source.spec.ts` - `scopeSource` save/reload and export/import; a pre-AB#7915 description imports and re-encodes byte-identically (AB#7915)
- `entity-selector-scope-path-editor.component.spec.ts` - Hop list: add/remove/reorder, associations from metadata, "Other role…", warnings, metadata failure, validation, accessibility (AB#7723)
- `widgets/stream-data-scope.widgets.spec.ts` - Line chart, bar chart and table send no query for an empty or pending scope (AB#7721); KPI in `kpi-widget.component.spec.ts`, process binding in `process-data.service.spec.ts`
- `widgets/runtime-scope.widgets.spec.ts` - Runtime and grouping queries follow the selector (AB#7725): table (SimpleRtQuery), bar chart (runtime + stream-data grouping), pie chart, KPI, gauge and stats grid with bound / empty / failed / pending / unbound scopes, spying on the query executor; one table case through the real executor checks the `rtId IN` GraphQL variables
- `query-executor.service.spec.ts` - `scopeRtIds`: runtime `rtId IN` filter AND-combined with the widget filters (also after a legacy family lookup), stream-data `arg.rtIds`, unbound unchanged (AB#7725)
- `default-widget-registrations.spec.ts` - runtime-query binding round trip and byte-identical re-encoding (AB#7725)
- `meshboard-data.service.spec.ts` - Data fetching, incl. batched association hops (AB#7723)
- `widget-registry.service.spec.ts` - Widget registration (45 tests)
- `widget-data-utils.spec.ts` - Utility functions incl. `findCellForField` exact-match priority / AB#4293 regression (65 tests), `formatWidgetNumber` / `getNumberFormat` cache (AB#7686)
- `heatmap-widget.component.spec.ts` - threshold coloring; value formatting byte-identical to the pre-AB#7686 implementation; date source per row type: stream-data rows use the top-level `timestamp` when `dateField` is `timestamp`, runtime rows only their cells (AB#7938)
- `widgets/heatmap-widget/heatmap-buckets.spec.ts`, `heatmap-widget.weighted.spec.ts`, `heatmap-widget.registration.spec.ts`, `heatmap-config-dialog.component.spec.ts` - weighted mean equals the exact raw mean on a rollup fixture, empty vs. 0 cells, bucket-end shift, 25-hour DST day, own window vs. board filter, persistence round trip and byte-identical old configs, dialog validation (AB#7956)
- `widgets/process-widget/process-widget.text-value.spec.ts` - `text.value` bindings: de-AT / en-GB / host language switch, connection text with `abs(value)`, "–" for no data / null / non-numeric / missing attribute, text inside a symbol via pass-through, diagrams without a text binding unchanged (AB#8022)
- `widgets/process-widget/process-value-aggregation.spec.ts`, `process-widget.aggregation.spec.ts` - process value aggregation sum / avg / min / max, expression order, empty and partial scope, validator fallbacks (AB#8024)
- `widgets/process-widget/process-binding-editor.spec.ts`, `process-binding-cards.component.spec.ts`, `process-config-dialog.component.spec.ts`, `process-widget.connection-direction.spec.ts` - process widget editor: binding cards (add / rename / duplicate / delete, keyboard, missing selector), legacy and named round trip, Binding / Aggregate columns, connection direction pick and runtime override (AB#8025)
- `widgets/process-widget/process-widget-bindings.spec.ts`, `services/process-data.service.bindings.spec.ts`, `process-widget.bindings.spec.ts`, `registrations/process-widget-registration.spec.ts` - named process bindings: legacy read, parallel load, own scope per binding, selector switch, pending / empty / error per binding, runtime entity from the selector, validator, error badge, unknown binding warned once, legacy byte-identical save and multi-binding round trip (AB#8023)
- `meshboard-formula.spec.ts` - Formula rewrite, validation, evaluation, cycle detection (AB#5364)
- `default-widget-registrations.spec.ts` - KPI dialog-apply + persistence round trip (`comparisonText` AB#5366, formula / output variable AB#5364, `decimalPlaces` AB#7686)
- `kpi-widget.component.spec.ts` - KPI formula value, publishing, chaining, cycles, multiplier before publish, `decimalPlaces` formatting (incl. negative zero)
- `kpi-decimal-places.spec.ts` - `decimalPlaces` normalisation (integer numbers 0-3 only, out-of-range and non-number values)
- `kpi-config-dialog.component.spec.ts` - KPI dialog formula validation, output-name and cycle checks, `decimalPlaces` save
- `components/formula-field/formula-field.component.spec.ts` - shared formula field: preview, syntax / unknown-variable messages, declared names, non-finite and non-numeric preview, clamp hint, insert, label/description wiring (AB#7950)
- `widgets/gauge-widget/gauge-widget.formula.spec.ts` - gauge formula: ok, same value as the KPI, live updates, pending, error, non-numeric, non-finite tooltip, clamping, config change, existing gauges unchanged (AB#7950)
- `widgets/gauge-widget/gauge-config-dialog.formula.spec.ts` / `gauge-config-dialog.formula-render.spec.ts` - gauge dialog Formula source: validation, Save state, result, rendered button/field/Save, keyboard reachability (AB#7950)
- `registrations/default-widget-registrations.gauge-formula.spec.ts` - gauge formula round trip, switching clears, legacy gauges encode/load unchanged (AB#7950)
- `widget-group-config-dialog.component.spec.ts` - widget-group dialog: KPI child `decimalPlaces` read, save, out-of-range (AB#7686)
- `association-targets-cache.spec.ts` - `getAssociationTargets` selects `rtId` on every entity row; round trip through a cache keyed by `rtId` (AB#7649)
- `url-sync.spec.ts` - URL sync on board switch: `:rtId` replace, `meshBoardSyncUrl` opt-in append, no-rewrite default (AB#4457)
- Chart value labels (AB#7235): see the spec list at the end of *Chart value labels*
- `widgets/widget-loading.widgets.spec.ts` - every widget shows the table's spinner (Kendo Grid loading mask) exactly while it loads; a KPI load: spinner while the query runs, gone with data, empty result or error, back on reload (AB#9735)
- `utils/meshboard-language.spec.ts` - `MESHBOARD_LANGUAGE` source (fixed / signal / absent), culture keys, lookup order (AB#7655)
- `widgets/table-widget/table-column-labels.spec.ts` - column `titles` / `valueLabels` resolution, malformed entries, dialog column merge (AB#7655)
- `widgets/table-widget/table-widget.labels.spec.ts` - headers follow the host language without refetch, value-label cells, one warning per column, numeric enum cells for the resolver (AB#7655)
- `widgets/table-widget/table-config-dialog.preserve-columns.spec.ts` - the table config dialog and registration keep authored columns on save and reload (AB#7655)
- `widgets/table-widget/table-widget-data-source.paging.spec.ts` - table paging: variable / time filter / scope / runtime filter change returns to page 1, plain refresh keeps the page, out-of-range page (Apollo 4 and 3 error shapes) re-queries page 1 without console error, no loop at offset 0, other errors unchanged (AB#8801)
- `widgets/table-widget/table-widget-data-source.list-binding.spec.ts` - the same through the real `mm-list-view` binding against a simulated asset repository (16 → 6 rows, INCOMPLETE_SLICE beyond the result): variable change queries OFFSET 0, unchanged refresh keeps page 2, shrunk data falls back to page 1 without console error (AB#8801)
- `widgets/table-widget/table-widget-data-source.single-page.spec.ts` - `isSinglePageResult` and `fitsOnOnePage`: first page holding every row, more rows, later page, failed fetch (AB#11810)
- `widgets/table-widget/table-widget.density.spec.ts` - the rendered table marks a single page (pager hidden) and keeps the pager otherwise; size container with the rem-based toolbar threshold; compact cell padding only inside the low-tile rule; no size container in the banner zone (AB#11810)

## Table in small tiles (AB#11810)

The tile height is fixed in px, the Kendo grid's toolbar, header and pager are in rem and grow with the Studio density
(root font size 12/14/16/18 px). `.table-widget` is a size container (`container-name: mm-table-widget`):
`@container mm-table-widget (max-height: 14rem)` hides `.k-grid-toolbar` and sets `padding-block: 0.25rem` on
`.k-table-th` / `.k-table-td` (default 0.75rem), so one row fits under the header in a three-row tile at 18 px; the
threshold and the padding are in rem, so they scale with the density. In the banner zone (`.banner-zone-item`, also
legacy `chromeless` widgets the registry maps to `banner`) the parent has no height, so
`:host-context(.banner-zone-item) .table-widget` sets `container-type: normal`: size containment would collapse the
widget to 0 px there. The data source sets `fitsOnOnePage` after every fetch (`isSinglePageResult`: skip 0 and total <= take); the
component binds it to the class `table-widget-single-page` on `mm-list-view`, which hides `.k-grid-pager`. A later page
of a shrunken result keeps the pager so the user can page back. `mm-list-view` is a flex item with `min-height: 0`.

## Table paging on changed inputs (AB#8801)

The list binding (shared-ui) owns `skip`; the table widget's data source only decides when to reset it.

- `TableWidgetComponent.refresh()` calls `TableWidgetDataSourceDirective.refetch()`, never a bare `fetchAgain()`.
  `refetch()` compares a signature of the query inputs outside the grid state with the one of the last fetch
  (`queryInputsSignature`: data source, widget filters with variables resolved, time filter **selection** and host
  period, entity-selector scope, and the board's `timeZoneMode` while a selection is active and no host period is set;
  time filter, zone and host period only for a persistent query without `ignoreTimeFilter`). Changed → `fetchAgain({ resetSkip: true })`, so the new query goes out with OFFSET 0;
  unchanged (auto-refresh, manual refresh) → the page stays. The selection, not the resolved instants, is compared,
  so a relative range does not reset the page on every auto-refresh.
- Both fetch paths end in `handleFetchError`: an out-of-range page (`isPageOutOfRangeError`, ASSET1002 /
  INCOMPLETE_SLICE) at an offset > 0 emits nothing, logs one warning and refetches page 1 on a microtask
  (`fetchAgain({ resetSkip: true })`); at offset 0 it cannot loop. Other errors keep the old behaviour (console error,
  no rows) until AB#8121.
- The persistent-query path forwards `queryOptions.forceRefresh` to `QueryExecutorService.execute`, so every
  `fetchAgain` (refresh, reset, recovery) goes to the network; plain paging stays `cache-first`.
- `isPageOutOfRangeError` is the octo-ui base class's (reads Apollo 3 and Apollo 4 errors since AB#8804); the
  directive's own Apollo 4 override of AB#8801 was removed in AB#8805.
- Both fetch paths opt out of the global INCOMPLETE_SLICE toast (AB#8805): the runtime-entity query passes
  `context: this.pageOutOfRangeContext`, the persistent-query path `handlesPageOutOfRange: true` to
  `QueryExecutorService.execute` (runtime and stream-data queries map it to the `OCTO_HANDLES_PAGE_OUT_OF_RANGE`
  context). The recovered out-of-range request therefore logs one warning and shows no toast; any other error of
  the query is still toasted by `OctoErrorLink`.

## Table column titles per language and value labels (AB#7655)

- The host language comes only from `MESHBOARD_LANGUAGE` (`provideMeshBoard({ language })`, `provideMeshBoardLanguage`),
  `utils/meshboard-language.ts`; never from `LOCALE_ID` (decided by Odin 2026-10-27).
- Pure resolution in `widgets/table-widget/table-column-labels.ts`; `TableWidgetComponent.listViewColumns` reads the
  language signal, so a language switch only rebuilds the column definitions (no refetch).
- Value-label cells are `dataType: 'component'` columns rendering `TableValueLabelCellComponent` (plain text, optional
  colour) — deliberately not the list view's badge, so the cells look like every other cell and `null` stays empty.
- The table config dialog must never rebuild columns it did not change (`mergeRuntimeEntityColumns`,
  `mergePersistentQueryColumns`); `applyConfigResult` takes `result.columns` for persistent-query tables.
  On the same query the dialog loads the query's current fields once (`loadQueryFields`) and drops kept
  columns the query no longer returns, adding its other fields as derived columns; a failed lookup keeps
  the columns unchanged.
- `resolveValueLabels` returns `null` when no label applies for the current language, so the column keeps
  its `dataType` rendering and the label resolver. Unlabelled values of a label column go through
  `formatUnlabelledValue` (`number` / `date` pipe semantics with `LOCALE_ID`). `valueLabels` with
  `statusMapping` is unsupported (warning).
- `config` is a plain `@Input`; `listViewColumns` / `columnsReady` read `_configVersion`, bumped in
  `ngOnChanges`, so a new config on the same instance recomputes them.
- `warnOnce` keys are `<widget id or per-instance key>|<field>|<hash of the problem list>`.

## Board and widget texts per language

- `resolveLocalizedText(fallback, texts, language)` in `utils/meshboard-language.ts` is the one resolver for an author
  text with a single default and a per-language map (`pickLocalizedText` lookup, `cleanLocalizedTexts` validation,
  shared with the table column labels). It returns the text and the ignored keys (`'*'` = the map is no object).
- `MeshBoardViewComponent`: `displayName` / `displayDescription` (computed: header and breadcrumb; an effect updates the
  breadcrumb after the initial load when the language changes), `widgetTitle(widget)` / `widgetDescription(widget)`
  (template, every `widget.title` of the view). `localizedText` logs one warning per subject, field and key list.
- Info icon: `.widget-info` in the grid tile header directly after the title, centred on the title line, the title truncates before it (`infoCircleIcon` size `medium` = 16px, colour `--kendo-color-subtle` like the time-shift caption, Kendo tooltip through `mmMeshBoardTooltip` and
  `aria-label`, focusable), only when `widgetDescription` is not empty. Banner widgets and chromeless tiles have no
  header in view mode, so no icon.
- Persistence: `mapWidgetToInput` writes `titles` / `description` / `descriptions` into the `Config` JSON only when set;
  `buildBaseConfig` reads them back verbatim (`localizedWidgetTextsOf`), every registration spreads the base. Board
  `names` / `descriptions` live in the description blob (`encodeVariablesInDescription`, omitted when unset).
- Period labels: `timeRangeLabels` is a computed of route data (wins) and `MeshBoardMessages.timeRangeLabels`.
- Specs: `utils/meshboard-language.localized-text.spec.ts`, `containers/meshboard-view/meshboard-view.localized-texts.spec.ts`,
  `services/meshboard-persistence.localized-texts.spec.ts`, `registrations/default-widget-registrations.localized-texts.spec.ts`,
  `dialogs/meshboard-manager-dialog/meshboard-manager-dialog.localized-texts.spec.ts`.

## Hover texts: Kendo tooltip instead of `title`

- `MeshBoardTooltipDirective` (`[mmMeshBoardTooltip]="templateRef"`, `components/meshboard-tooltip/`, internal) puts
  Kendo's `TooltipDirective` on its host as a host directive (`showOn: 'none'`, `filter: ''`) and
  opens it on `mouseenter` and `focus`, closes it on `mouseleave`, `blur` and Escape on the host. While it is open a
  `keydown` listener on the document also closes it on Escape, when the tooltip was opened by hover and the focus is
  elsewhere (the value marker is not focusable); the listener is removed on close and on destroy. Keep the host's
  `(keydown.escape)` binding: it runs before Kendo's own keydown handler on the host, which throws "Invalid selector"
  with `filter: ''` when it still finds the popup open. The content is an `ng-template`
  next to the host, so a text that changes (language switch, time filter) also changes in an open tooltip. The side is
  `mmMeshBoardTooltipPosition` (Kendo `Position`, default `top`), read when the tooltip opens. `null` instead of a
  template opens nothing; the value marker passes `null` when its `tooltip` text is empty.
- The time-shift caption is text, not an icon, so it marks its tooltip with the definition-tooltip cue: dotted
  underline in `currentColor` (the caption's `--kendo-color-subtle`), `text-decoration-thickness: from-font`,
  `cursor: help`, and a `:focus-visible` outline in `--kendo-color-primary`. It has `tabindex="0"` and opens its
  tooltip `bottom`, because above it sits the widget title. The info icon (at the top of the tile header) and the
  value markers (table cells) keep `top`: nothing of their own widget is above them that the tooltip would hide.
- Used by the widget info icon (view), `mm-time-shift-caption` (`role="note"`, `tabindex="0"`, `aria-label` = the tooltip text) and
  `mm-table-value-marker-cell` (the `aria-label` stays on the icon image). None of them has a `title` attribute: Kendo
  copies a `title` into its own tooltip only on hover, so the browser's tooltip would still appear on focus or
  before Kendo removes it. Do not add `title` next to the directive.
- No styles of its own: the look comes from the host's Kendo theme (`--kendo-color-*`), light and dark.
- `@progress/kendo-angular-tooltip` is a peer dependency (`^24.1.0` like the other Kendo peers) and a workspace
  dependency in the exact Kendo version of the workspace.
- Specs: `components/meshboard-tooltip/meshboard-tooltip.directive.spec.ts` (focus, blur, Escape, one tooltip, live
  text), the styled-tooltip blocks of `time-shift-caption.component.spec.ts` and `table-value-marker-cell.component.spec.ts`,
  and the info icon tests of `meshboard-view.localized-texts.spec.ts`; helpers in `testing/meshboard-tooltip.helpers.ts`.

## Other widget texts per language

- One shape: a single text `<prop>` stays the fallback, `<prop>s` (`Record<string, string>`) holds the translations;
  a chart category or series name may itself be such a map (`LocalizedChartValueLabels`). The README lists every key.
- Widgets resolve through `injectWidgetTextResolver()` / `createWidgetTextResolver(language)` in
  `utils/meshboard-language.ts`: `resolveLocalizedText` plus one console warning per subject, field and key list. Assign
  it in the constructor (Vitest class-field rule above), and read it in a `computed` or the template so it follows the
  language signal. Chart names: `resolveChartValueLabels(labels, resolve)` before `configuredValueLabel` /
  `seriesLabelsByRawValue`; `additionalSeries` go through `localizedAdditionalSeries()` (label replaced, key unchanged).
- Bar and line charts bake names into the loaded series (series are keyed by name), so an effect reloads them on a
  language change; every other widget relabels without a query.
- Persistence: widget-level maps are listed in `WIDGET_LOCALIZED_TEXT_KEYS` (`services/widget-registry.service.ts`);
  `mapWidgetToInput` writes them for every type like `titles`, `localizedWidgetTextsOf` reads them into the base config,
  so registrations and dialogs need no change for them. Item maps ride with the item (stats, tiles, series, reference
  lines and child templates are stored whole; `parseTableRowExtras` and the table registration carry `labels` /
  `tooltips`; `normalizeChartValueLabels` keeps per-language names). The line chart registration stores the single
  `valueAxisTitle` (fallback of `valueAxisTitles`) only when it is set, so line charts without it encode unchanged.
- Dialogs: item rows keep `localizedItemTexts(item)` (`ITEM_LOCALIZED_TEXT_KEYS`) and spread them back on save (stats
  grid, summary card, status list); the bar dialog copies `names` of a kept static series, the table dialog marker
  `tooltips` and the row action `labels`, the widget-group dialog `titleTemplates` and the child's maps; chart
  registrations merge the board's per-language names back with `withPerLanguageValueLabels`.
- Specs: `widgets/widget-texts.localized-texts.spec.ts`, `widgets/chart-widgets.localized-texts.spec.ts`,
  `widgets/config-dialogs.localized-texts.spec.ts`, `services/meshboard-persistence.widget-texts.spec.ts`,
  `utils/chart-value-labels.localized-texts.spec.ts`.

---

## GraphQL Queries

Located in `src/lib/graphQL/`:

| File | Description |
|------|-------------|
| `getDashboards.ts` | List MeshBoards |
| `getDashboardWithWidgets.ts` | MeshBoard with widget details |
| `createDashboard.ts` | Create MeshBoard |
| `updateDashboard.ts` | Update MeshBoard |
| `createDashboardWidget.ts` | Create widget |
| `updateDashboardWidget.ts` | Update widget |
| `deleteEntities.ts` | Delete entities |
| `executeRuntimeQuery.ts` | Execute persistent query |
| `getSystemPersistentQueries.ts` | List available queries |
| `getDashboardEntity.ts` | Fetch single entity |
| `getEntitiesByCkType.ts` | Fetch entities by type |
| `getCkModelsWithState.ts` | CK models with state |
| `getAssociationTargets.ts` | Association targets of one entity (with attributes); one-hop child scope |
| `getAssociationTargetRtIds.ts` | Batched association hop: target rtIds of many entities (multi-hop child scope, AB#7723) |
| `getCkTypeAssociationRoles.ts` | Associations of a CK type (association widget dialog, child scope hop list) |

---

## Theming / CSS Hooks for Host Applications

The MeshBoard library uses **neutral, theme-agnostic defaults**. Host applications can style all buttons consistently using standardized CSS classes exposed by the library.

### Standard CSS Classes

| CSS Class | Applied To | Purpose |
|-----------|-----------|---------|
| `mm-dialog-actions` | All dialog footer button containers (Save/Cancel) | Style dialog action buttons |
| `mm-toolbar-actions` | MeshBoard toolbar button area | Style toolbar buttons |

These classes are present on **every** dialog and toolbar in the library, providing a single CSS hook for consistent theming.

`mm-dialog-actions` is also the **layout** hook (AB#6464): the dialog footer look - right-aligned, 34 px
buttons, `--theme-space-2` gap, divider and padding, danger fill for `themeColor="error"` - is defined once
in the octo-ui styles (`dialog-actions` mixin, included by `octo.styles()`). Dialog components write
`<div class="mm-dialog-actions">` (or `<kendo-dialog-actions>` with `MmDialogActionsDirective` from
`@meshmakers/shared-ui`) and **no footer CSS of their own**; a guard spec in shared-ui
(`dialog-actions.guard.spec.ts`) fails the build otherwise.

### Button Patterns

All MeshBoard buttons follow these Kendo conventions:

| Button Role | Kendo Attributes | Kendo CSS Class |
|-------------|------------------|-----------------|
| Primary action (Save, Add, Create) | `themeColor="primary"` | `.k-button-solid-primary` |
| Secondary action (Cancel, Close) | `fillMode="flat"` | `.k-button-flat` |
| Icon button (edit, delete, gear) | `fillMode="flat"` + `[svgIcon]` | `.k-button-flat` |
| Toggle button (mode selector) | `[fillMode]="condition ? 'solid' : 'outline'"` | `.k-button-solid` / `.k-button-outline` |

### Host App Styling Example

```scss
// Style all MeshBoard dialog buttons (inside Kendo Windows)
.k-window-content .mm-dialog-actions .k-button {
  // Your button base styles here
}

// Style primary action buttons specifically
.k-window-content .mm-dialog-actions .k-button-solid-primary {
  background: linear-gradient(180deg, rgba($accent, 0.3), rgba($accent, 0.15));
  border: 1px solid rgba($accent, 0.5);
  color: #ffffff;
}

// Style secondary/cancel buttons
.k-window-content .mm-dialog-actions .k-button-flat {
  background: transparent;
  border: 1px solid rgba($accent, 0.3);
  color: $accent;
}

// Style MeshBoard toolbar buttons
.mm-toolbar-actions .k-button {
  // Your toolbar button styles
}
```

### Legacy CSS Classes (backward compatible)

The original class names remain for backward compatibility:

| Legacy Class | Standard Class |
|-------------|----------------|
| `action-bar` | `mm-dialog-actions` |
| `dialog-actions` | `mm-dialog-actions` |
| `edit-actions` | `mm-dialog-actions` |
| `toolbar-right` | `mm-toolbar-actions` |

---

## Dependencies

- `@angular/core` - Angular framework
- `@progress/kendo-angular-grid` - Kendo Grid
- `@progress/kendo-angular-charts` - Kendo Charts
- `@progress/kendo-angular-gauges` - Kendo Gauges
- `@progress/kendo-angular-dialog` - Kendo Dialog
- `@progress/kendo-angular-buttons` - Kendo Buttons
- `@progress/kendo-angular-inputs` - Kendo Inputs
- `apollo-angular` - GraphQL client
- `@meshmakers/octo-services` - Backend services, DTOs
- `@meshmakers/octo-ui` - UI components, CK type selector
- `@meshmakers/shared-ui` - Shared UI utilities

---

## Widget loading spinner (AB#9735)

- Every data-loading widget renders `mm-widget-loading` (`components/widget-loading/`) while its loading state
  holds (`isLoading()`, service health: `healthStatus() === 'loading'`). The component is the Kendo Grid's loading
  mask (`.k-loading-mask` with `k-loading-text` / `k-loading-image` / `k-loading-color`), the spinner the table
  widget shows through `mm-list-view`, so every widget shows the same spinner. It covers its nearest positioned
  ancestor: the widget root carries `position: relative`.
- Widgets that showed `...`, "Loading..." or a spinner of their own (bar, line, pie, gauge, heatmap, KPI, entity
  card, entity with associations, AI insights, process, widget group) show it in that place; the others (stats
  grid, summary card, status indicator, status list, alert banner, alert list, service health and the cockpit
  widgets) show it over their content. Status texts ("Checking...", the cockpit's translated loading texts) stay.
- The markdown widget loads no data and has no spinner.
- A new widget of this library uses `@if (isLoading()) { <mm-widget-loading /> }` inside a root with `position: relative`.

---

## Chart redraw stability (AB#5568)

Kendo charts redraw — and re-run their series animation — whenever a bound input gets a new
reference. The pie / donut looped (tiny → full size) while hovered: tooltips mutate `<html>`,
which bumped the theme version, and the inline `[plotArea]="{ … margin: plotAreaMargin() }"`
literal was a new object on every change detection. Rules:

- `observeThemeChanges` fires only when `themeSignature()` changes (`data-theme`, OS scheme,
  resolved status colours) — never on bare `class` / `style` mutations of `<html>`.
- Data `computed`s bound to `[data]` use `{ equal: sameChartItems }` so equal values keep the array.
- Never bind object literals containing method calls that return new objects to chart inputs;
  return constant objects (`PieChartWidgetComponent.plotArea()`). A template literal over
  primitive signal values (`{ color: chartTheme().text }`) is fine: Angular memoizes it on the
  values, so it only changes when a colour changes.
- **Live theme switch:** Kendo reads its chart theme from the DOM once per page load, so legend,
  axis and data labels kept the load-time (e.g. dark) colours after Dark → Light until reload.
  Every chart widget takes `chartTheme = injectChartTheme()` (`utils/chart-theme.ts`: a signal of
  `chartThemeColors()` — `text` / `muted` / `grid` from `--theme-text-secondary`,
  `--theme-text-muted`, `--theme-border-subtle` with Kendo-token and neutral fallbacks) and binds
  the colours into legend labels, axis labels / titles, grid lines and series labels. The signal
  emits a new object only when `themeSignature()` (which includes these colours) changes.
- Pinned in `utils/chart-categories.spec.ts`, `utils/chart-theme.spec.ts` and the pie spec. The
  cockpit KPI sparkline is plain SVG with CSS variables and needs no theme observer.

---

## Cockpit Widgets (AB#5558)

`src/lib/cockpit/` — the Home cockpit elements of the Refinery Studio (AB#5545) as widget types
(`attentionList`, `adapterStatus`, `ckModelState`, `pipelineExecutions`) plus the per-user
`recentItems` list; catalogue and host setup in the README ("Cockpit Widgets").

```
cockpit/
├── cockpit-host.ts                  # COCKPIT_VIEWER_ACCESS / COCKPIT_LINK_RESOLVER / COCKPIT_EXPLAIN_HANDLER / COCKPIT_RECENT_ITEMS, provideCockpitWidgetHost
├── cockpit-context.service.ts       # tenant, allows(roles, models) (fails closed), resolveLink, explain
├── cockpit-widget-registrations.ts  # registerCockpitWidgets / provideCockpitWidgets (+ built-in providers)
├── attention/                       # AttentionProvider contract, CockpitAttentionService, providers/
├── data/                            # adapter states + CK model counts (10 s per-tenant share)
├── kpi/                             # pure KPI mapping (adapterKpi, executionKpi, ckModelKpi, sparklineGeometry) + CockpitKpiService
└── widgets/                         # AttentionListWidget, CockpitKpiWidget (one component for 3 types), RecentItemsWidget, config dialogs, shared styles
```

- **Shared rules live here now.** `utils/adapter-online.ts` (THE adapter online rule) and
  `utils/pipeline-executions.ts` (24 h histogram + execution counting) moved from the Studio, which
  re-exports them; change them here only. Since AB#5583 the backend's `hourlyBuckets` hold every
  counted execution and `last24Hours*` = the sum of the 24 clock-hour buckets ending with the hour
  of `lastUpdatedAt`: `buildHourlyHistogram` adds nothing to the current bar (the old numeric
  seed arguments are ignored) and ends the bars with the hour of `options.anchor`
  (`lastUpdatedAt`, newest over pipelines via `latestStatisticsUpdate`) when that is less than an
  hour from now; `countPipelineExecutions` adds a latest execution only when it started after
  both `lastUpdatedAt` and `lastExecutionAt` (only `lastExecutionAt` when the field is missing).
- **Gating.** Every provider / KPI checks the roles + CK models needed to open what it links to,
  before any request. Missing `COCKPIT_VIEWER_ACCESS` = no role = hidden.
- **Viewer-dependent collapse.** Non-builders get "Not available" (never role text) and the widget
  calls `MeshBoardStateService.setWidgetHiddenForViewer`; `MeshBoardViewComponent.visibleWidgets`
  drops such widgets outside edit mode and closes empty rows (`utils/compact-layout.ts`
  `collapseEmptyRows`, presentation only). The flag set is cleared on board switch.
- **Recent items** (`recentItems`) is per user: the board stores only `maxItems` (default 8,
  clamped 1–20); one compact line per entry (label, muted kind, relative time), so eight rows fit
  a 2-row tile (AB#5558); rows come from the host's `COCKPIT_RECENT_ITEMS` source (`items(limit)`, `open`,
  optional `revision` signal / `openPalette`). The library never imports host code; the host
  re-checks visibility and owns navigation (real `href` + `open` on a plain left click). No
  source = "Not available" + collapsed. It is **not** in `COCKPIT_WIDGET_TYPES` (those are the
  health widgets hosts use to decide on their fallbacks).
- **Persistence** is `dataSourceType: 'static'` + small JSON (`providerIds` omitted for "all",
  never an empty array; unknown provider ids are ignored at run time). The parser tolerates
  foreign values (wrong types → defaults).
- **Seed contract.** `cockpit-widget-registrations.spec.ts` holds the TenantCockpit seed rows as
  a fixture, checks they deserialize/serialize identically and do not overlap, and compares the
  fixture with the real seed when `../../../octo-platform-services` exists (worktree pair).
- Tests: `attention.spec.ts`, `providers/attention-providers.spec.ts`, `kpi/cockpit-kpi.spec.ts`,
  `data/cockpit-data.spec.ts`, `widgets/cockpit-widgets.spec.ts`, `widgets/recent-items-widget.spec.ts`, `cockpit-widget-registrations.spec.ts`,
  `utils/adapter-online.spec.ts`, `utils/pipeline-executions.spec.ts`.

---

## Process Widget data bindings (AB#8023)

A process widget maps diagram properties (`transformProperties`) to runtime values through
`propertyMappings`. Since AB#8023 the values can come from **several named bindings**, each scoped by its
own entity selector — e.g. one EnergyIQ flow picture with the followers `netz`, `pv`, `batterie`,
`wallboxen`, `geraete` of the leader selector `standort`.

```yaml
# MeshBoardWidget config (JSON in the seed; shown as YAML)
processDiagramRtId: 65a1b2c3d4e5f60123456789
bindings:
  - { name: netz,      mode: persistentQuery, queryRtId: <rtId>, queryFamily: streamData, entitySelectorId: netz }
  - { name: pv,        mode: persistentQuery, queryRtId: <rtId>, queryFamily: streamData, entitySelectorId: pv }
  - { name: batterie,  mode: runtimeEntity,   ckTypeId: <domain-model>/Battery, entitySelectorId: batterie }  # no rtId: selector's entity
  - { name: wallboxen, mode: persistentQuery, queryRtId: <rtId>, queryFamily: runtime, entitySelectorId: wallboxen }
  - { name: geraete,   mode: persistentQuery, queryRtId: <rtId>, queryFamily: runtime, entitySelectorId: geraete }
propertyMappings:
  - { propertyId: gridPower,    sourceType: column,    sourcePath: power_avg,     bindingName: netz }
  - { propertyId: pvPower,      sourceType: column,    sourcePath: power_avg,     bindingName: pv }
  - { propertyId: batterySoc,   sourceType: attribute, sourcePath: stateOfCharge, bindingName: batterie }
  - { propertyId: wallboxPower, sourceType: column,    sourcePath: power,         bindingName: wallboxen }
```

- **Model** (`process-widget-config.model.ts`): `ProcessWidgetBinding` (`name` unique, `mode`, `ckTypeId` /
  `rtId` or `queryRtId` / `queryName` / `queryFamily`, `ignoreTimeFilter`, `entitySelectorId`, `filters`) and
  `DiagramPropertyMapping.bindingName`. Helpers in `process-widget-bindings.ts` (pure, unit-tested):
  `resolveProcessBindings`, `legacyProcessBinding`, `mappingBindingName`, `processBindingConfigError`,
  `validateProcessWidgetBindings`, `parsePersistedProcessBindings`, `toPersistedProcessBindings`.
- **Compatibility:** a config without `bindings` (or with an empty list) is read as one binding named
  `default` (`DEFAULT_PROCESS_BINDING_NAME`) from the legacy fields `dataBindingMode`, `bindingCkTypeId`, …;
  a mapping without `bindingName` reads `default`. Legacy widgets load, refresh and save byte-identically.
  A widget saved with exactly one binding named `default` and no `timeShift` is written in the legacy shape (it has no
  field for the shift); any other
  binding list is written as `bindings` (only set keys).
- **Loading** (`ProcessDataService.loadBindings`): all bindings in parallel, one `BoundDataResult` per name
  (with `bindingName`). Per binding the AB#7721 scope contract applies: `pending` → result `pending`, no
  query; `empty` → no rows / no entity (no value, never a stale one); `scoped` → query with `scopeRtIds`.
  A runtime-entity binding with `rtId` loads that entity (variables resolved); without `rtId` it loads the
  first rtId of its selector's resolved scope (CK type from `ckTypeId`, else from a selector without
  `childScope`); no pick → no entity. A thrown error becomes the binding's `error` — never the others'.
  `loadBoundData(config)` still loads the legacy binding only.
- **Widget:** each mapping reads from its binding (`boundDataByBinding`); pending bindings are left out, so
  their properties keep the default while the others render. The widget stays loading only while every
  binding is pending (a legacy widget: its one binding — as before). A failing binding is named in a small
  badge (`bindingErrors`, `Binding pv: <message>`, Kendo error colour variables); legacy widgets show no
  badge (unchanged). Config issues — duplicate or empty names, a runtime-entity binding with neither `rtId`
  nor selector, a missing query rtId / CK type, an unknown selector, a mapping with an unknown
  `bindingName` — are logged once per widget instance with `console.warn`; the affected property keeps its
  default.
- **Refresh:** bindings reload when the view calls `triggerRefresh()` (after every pick change and after the
  initial picks resolved), so a leader switch re-queries all bindings in one refresh.
- **Dialog:** see *Process widget editor (AB#8025)* below.
- **Connections** (flow lines such as PV→Haus, Netz↔Haus, Haus↔Batterie) are line / polyline / path
  primitives whose effects come from `propertyBindings`. Their property can be mapped to **any** binding,
  so `animation.enabled`, `visible` and `style.stroke.color` follow the binding the author picked, not
  the first one. Direction from the sign of the value, with existing effects only:

  | Effect on the line | Expression |
  |---|---|
  | forward flow animation (`stroke-dashoffset` 15 → 0), `animation.enabled` | `value > 0` |
  | reverse flow animation (0 → 15), `animation.enabled` | `value < 0` |
  | line `visible` | `value != 0` |
  | `style.stroke.color` | `value > 0 ? '#c62828' : (value < 0 ? '#2e7d32' : '#888888')` |
  | arrow line with `markerEnd` / with `markerStart`, `visible` | `value > 0` / `value < 0` |

  0 and "no value" (pending or empty binding → the property default, 0; an `animation.enabled` context
  without a value is 0) give no flow and a hidden or neutral line. Show the absolute value with a second
  property on the same column with expression `abs(value)` and bind a text on the line with the
  `text.value` effect (AB#8022): it shows `1,8 kW`, the line's effects carry the sign, and while the
  property has no value the text shows "–" (the line effects still see the default). Legacy element
  connections (`ProcessConnection.animation.dataBinding`) keep their own element binding (unchanged).
  Spec: `process-widget.bindings.spec.ts` *connections driven by any binding*.
- **Aggregation (AB#8024)** sits on the mapped value, not on the binding, so one binding gives both the sum of
  power and the average state of charge:

  ```yaml
  propertyMappings:
    - { propertyId: devicesPower, sourceType: column, sourcePath: activePower, bindingName: geraete, aggregate: sum, expression: value / 1000 }
    - { propertyId: socAvg,       sourceType: column, sourcePath: stateOfCharge, bindingName: geraete, aggregate: avg }
  ```

  | `aggregate` | Value |
  |---|---|
  | absent / `first` | cell of the first row, unchanged (legacy behaviour) |
  | `sum` / `avg` / `min` / `max` | over the numeric cells of all rows of the scope (numbers and numeric strings; null, undefined, other text skipped) |

  Rules (pure helpers in `process-value-aggregation.ts`: `aggregateQueryColumn`, `isPartialAggregate`,
  `processAggregateIssue`; `mappingAggregateIssue` in `process-widget-bindings.ts`):
  - Order: aggregate over the rows, then the mapping `expression` on the result, then type coercion.
  - Zero rows or no numeric cell ⇒ the property is `undefined` (no value): its effects are skipped, a bound text
    shows "–", a connection's `animation.enabled` sees 0. Not 0 and not the property default.
  - `totalCount` > loaded rows (query limit `first: 1000`) ⇒ the aggregate is computed over the loaded rows and
    one `console.warn` per widget instance names the binding and the counts.
  - **Query bindings only.** A runtime-entity binding loads one entity (the first of its selector's scope), so
    there is nothing to aggregate; to aggregate over all entities of a scope bind a runtime persistent query with
    the selector (decided in AB#8024, matching the AB#7941 need: sum over the wallboxes and devices of the picked
    site, both query bindings). An aggregate other than `first` on a runtime-entity binding, an `attribute`
    mapping or a non-`number` property is reported once by `validateProcessWidgetBindings` (the widget passes the
    diagram's property types) and falls back to the first row.
  - Persistence: mappings are stored verbatim, so `aggregate` round-trips; mappings without it encode unchanged.
    Legacy element bindings (`process-data.service.ts`) are not affected. Editor control: the Aggregate column (AB#8025).
  - Specs: `process-value-aggregation.spec.ts`, `process-widget.aggregation.spec.ts`, the aggregate round trip in
    `registrations/process-widget-registration.spec.ts`.

## Process widget editor (AB#8025)

The process widget dialog (`process-config-dialog.component.ts`, wireframe sections B/C agreed with the
connection condition on AB#7954) edits the AB#8023/AB#8024 model without YAML.

- **Data Binding tab** = `mm-process-binding-cards` (`process-binding-cards.component.ts`): one card per binding
  (`ProcessBindingDraft`, built by `draftsFromBindings` from `resolveProcessBindings`, so a legacy widget opens with
  one card "Default" = the implicit `default` binding). Card fields: name (required, unique; `bindingNameError`
  inline), source (persistent query / runtime entity), CK type + entity or persistent query (+ the stream-data
  time-filter toggle), "Follows entity selector" (all selectors of the board plus "None"; a follower is labelled
  `(follower of <leader>)`), filters. Header: name, source tag, `selector: <id>`, warning tag *Selector not on this
  board*, icon buttons duplicate / delete (`MM_ACTION_ICONS`). Delete opens an inline confirmation that lists the
  properties whose mappings will be cleared (`mappingsUsingBinding`). Empty state: "No data binding yet…" with one
  "Add binding" action. Keyboard: the header is a tab stop (`role="button"`, `aria-expanded`); Enter / Space toggles,
  Delete starts the confirmation (keys on the header buttons are theirs); focus moves to the new card's name, to the
  confirmation, back to the header or to "Add binding". Narrow dialog (container < 560 px): one column, the selector
  meta under the name.
- **Renames:** mappings follow a card's name only while the name is valid (`committedName`), so a name that briefly
  equals another binding's never merges two bindings' mappings (`renameBindingInMappings`); delete clears the
  binding's mappings (`clearMappingsOfBinding`).
- **Mappings tab** (disabled until a binding exists): Property · Type · Binding · Field · Aggregate · Expression.
  Binding = card names (an unknown stored name stays visible as `(unknown binding)`); Field = attribute combobox for
  runtime-entity bindings (attributes of the CK type, loaded once per type), else a column text box; Aggregate =
  `PROCESS_AGGREGATE_OPTIONS`, fixed to "First row" by `isAggregateFixed` (non-number property or runtime-entity
  binding). `first` is written as no `aggregate`, `default` as no `bindingName` (`withAggregate`, `withBindingName`).
  On Save the `sourceType` of each mapping follows its binding's source (`sourceTypeForMode`).
- **Connections** (same tab): `findDiagramConnections` lists top-level line / polyline / path primitives with a
  direction effect (`CONNECTION_DIRECTION_EFFECTS`: `animation.enabled`, `visible`, `style.stroke.color`,
  `style.stroke.opacity`, `style.opacity`). Per line a "Direction from" dropdown: "As in diagram (<property>)" or any
  number property; the row says which mapped value it follows (`Direction from grid ← netz · power (Sum)`). Stored as
  `connectionDirections: [{ connectionId, propertyId }]` (only overrides). At load the widget calls
  `applyConnectionDirections` (pure, never mutates the diagram): every direction effect of that line is bound to the
  picked property, so the sign of that value carries the direction exactly as described in *Connections* above.
  Unknown connection / property → one `console.warn`, ignored (`connectionDirectionIssues`). Changing the diagram in
  the dialog drops the overrides.
- **Layout rules (AB#8025 layout fixes):** the dialog is ~600 px wide at any viewport, so its tab content is a
  `container-type: inline-size` and the layout switches on the container (560 px). Mapping rows use two equal columns
  there (property + type, Binding | Aggregate, Field | Expression), never a fixed narrow column for an input; the
  Field input shows its value as tooltip. The delete confirmation uses `--kendo-color-surface-alt` /
  `--kendo-color-on-app-surface` with an error-coloured edge (the `error-subtle` token stays light in the dark
  theme). The shared `mm-field-filter-editor` (octo-ui) keeps its grid at 680 px minimum inside a horizontally
  scrolling frame (`.filter-grid-scroll`), so a narrow card scrolls instead of cutting off Value and the row actions.
  Plain connections between elements are not flow lines: they carry no property-driven direction, so only
  line / polyline / path primitives with a direction binding are listed (the empty hint says so).
- **Save** is blocked while `bindingDraftIssues` reports anything (empty / duplicate name, selector not on the board,
  incomplete source); the messages are listed above the dialog actions. `bindingResultFields`: no card → no binding
  (`dataBindingMode` stays absent when it was absent), one card named `default` → legacy fields, otherwise `bindings`.
  `applyConfigResult` writes the legacy fields and sets `bindings` / `connectionDirections` only when present.
- Pure helpers: `process-binding-editor.ts`. Specs: `process-binding-editor.spec.ts`,
  `process-binding-cards.component.spec.ts`, `process-config-dialog.component.spec.ts` (legacy and named round trip
  through the registry, missing selector, rename / delete, mapping columns, connections),
  `process-widget.connection-direction.spec.ts`, `registrations/process-widget-registration.spec.ts`.

## Process Designer

The Process Designer widget is documented in the parent `frontend-libraries/CLAUDE.md` file. See sections:
- Process Designer Overview
- Key Components and Services
- SVG Import
- Primitive Types
- Grouping
