# @meshmakers/octo-ui

Angular library providing reusable UI components for OctoMesh applications.

## Features

- **Data Sources** - GraphQL-based data source abstractions for list views and hierarchies
- **Property Grid** - Dynamic property editor with type-aware value display
- **Runtime Browser** - Tree/detail view with create and update editors for runtime entities
- **Selector Dialogs** - Attribute and CK type selection dialogs
- **Filter Editor** - Visual query filter configuration
- **Theme Independent** - Works with any Kendo UI theme

## Documentation

- [Developer Documentation](CLAUDE.md) - Complete API reference and usage examples

## Quick Start

### 1. Import Components

```typescript
import {
  PropertyGridComponent,
  CkTypeSelectorInputComponent,
  AttributeSelectorDialogService
} from '@meshmakers/octo-ui';

@Component({
  imports: [PropertyGridComponent, CkTypeSelectorInputComponent],
  // ...
})
export class MyComponent {}
```

### 2. Use Property Grid

```typescript
import { PropertyGridComponent, PropertyGridItem, AttributeValueTypeDto } from '@meshmakers/octo-ui';

@Component({
  template: `
    <mm-property-grid
      [properties]="properties"
      [readOnlyMode]="false"
      (propertyChange)="onPropertyChange($event)">
    </mm-property-grid>
  `
})
export class EntityDetailComponent {
  properties: PropertyGridItem[] = [
    {
      id: 'name',
      name: 'name',
      displayName: 'Customer Name',
      value: 'Acme Corp',
      type: AttributeValueTypeDto.StringDto,
      readOnly: false,
      category: 'General'
    }
  ];

  onPropertyChange(event: PropertyChangeEvent) {
    console.log('Property changed:', event.propertyId, event.newValue);
  }
}
```

### 3. Use CK Type Selector

```typescript
import { CkTypeSelectorInputComponent, CkTypeSelectorItem } from '@meshmakers/octo-ui';

@Component({
  template: `
    <mm-ck-type-selector-input
      [(ngModel)]="selectedType"
      [ckModelIds]="['OctoSdkDemo']"
      (ckTypeSelected)="onTypeSelected($event)">
    </mm-ck-type-selector-input>
  `
})
export class TypeSelectorComponent {
  selectedType: CkTypeSelectorItem | null = null;

  onTypeSelected(type: CkTypeSelectorItem) {
    // Use type.rtCkTypeId for runtime queries
    console.log('Selected:', type.rtCkTypeId);
  }
}
```

### 4. Use Data Source with List View

```typescript
import { OctoGraphQlDataSource, FetchDataOptions, FetchResultTyped } from '@meshmakers/octo-ui';
import { DataSourceBase, ListViewComponent } from '@meshmakers/shared-ui';

@Directive({
  selector: '[appCustomerDataSource]',
  exportAs: 'appCustomerDataSource',
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => CustomerDataSourceDirective) }]
})
export class CustomerDataSourceDirective extends OctoGraphQlDataSource<CustomerDto> {
  private readonly getCustomersGQL = inject(GetCustomersDtoGQL);

  constructor() {
    super(inject(ListViewComponent));
    this.searchFilterAttributePaths = ['name', 'email'];
  }

  fetchData(options: FetchDataOptions): Observable<FetchResultTyped<CustomerDto>> {
    return this.getCustomersGQL.fetch({
      variables: {
        first: options.state.take,
        after: GraphQL.offsetToCursor(options.state.skip ?? 0),
        sortOrder: this.getSortDefinitions(options.state),
        fieldFilter: this.getFieldFilterDefinitions(options.state),
        searchFilter: this.getSearchFilterDefinitions(options.textSearch)
      },
      fetchPolicy: 'network-only'
    }).pipe(map(result => new FetchResultTyped<CustomerDto>(
      result.data?.runtime?.customers?.items ?? [],
      result.data?.runtime?.customers?.totalCount ?? 0
    )));
  }
}
```

## Available Components

| Component | Description |
|-----------|-------------|
| `PropertyGridComponent` | Dynamic property grid with type-aware editing |
| `PropertyValueDisplayComponent` | Read-only value display with type formatting |
| `CkTypeSelectorInputComponent` | Autocomplete input for CK type selection |
| `FieldFilterEditorComponent` | Visual filter editor for queries |
| `EntityIdInfoComponent` | Entity ID display with copy-to-clipboard dropdown |
| `OctoLoaderComponent` | Animated OctoMesh logo loading indicator |
| `PageComponent` (`MM_PAGE`) | `<mm-page>` page layout: optional header (title, subtitle, actions) + scrolling content, no footer |

## Available Services

| Service | Description |
|---------|-------------|
| `PropertyConverterService` | Convert entities to property grid items |
| `AttributeSelectorDialogService` | Open attribute selection dialog |
| `AttributeSortSelectorDialogService` | Open attribute selection with sort order |
| `CkTypeSelectorDialogService` | Open CK type selection dialog |

## Data Source Classes

| Class | Description |
|-------|-------------|
| `OctoGraphQlDataSource` | Base class for GraphQL list data sources |
| `OctoGraphQlHierarchyDataSource` | Base class for tree/hierarchy data sources |
| `FetchResultTyped` | Typed result wrapper with items and totalCount |

## Branding

Per-tenant branding (logo, title, palette) with light/dark mode and a configurable
Settings page. See [`src/lib/branding/BRANDING_USAGE.md`](./src/lib/branding/BRANDING_USAGE.md).

```typescript
// app.config.ts
import { provideOctoBranding } from '@meshmakers/octo-ui';

providers: [
  provideOctoBranding({
    defaults: { appName: 'MyApp', appTitle: 'MyApp' },
    fallbackAssets: { headerLogo: '/logo.svg', favicon: '/favicon.ico' },
  }),
];
```

Wire `/settings` route:

```typescript
// app.routes.ts
import { BRANDING_ROUTES } from '@meshmakers/octo-ui';

{ path: 'settings', canActivate: [adminGuard], children: BRANDING_ROUTES }
```

Drop the standalone components into your shell wherever they belong, and
bind your header/footer chrome to the CSS vars the library writes:

```html
<header class="my-header">
  <mm-theme-switcher />
  <!-- Render the logo inline; inject BrandingDataSource and bind .branding().headerLogoUrl -->
  <img [src]="logoUrl()" alt="" class="my-header-logo" />
</header>
```

```scss
.my-header {
  background: linear-gradient(
    to right,
    var(--app-header-gradient-start),
    var(--app-header-gradient-end)
  );
  color: var(--app-header-text);
}
```

See [`src/lib/branding/BRANDING_USAGE.md`](./src/lib/branding/BRANDING_USAGE.md)
for the full list of CSS variables the library updates and the host-app
contract for the surface ladder.

## Page layout (`mm-page`)

`<mm-page>` (`PageComponent`) is the token-based page frame that replaces the
LCARS header / content panel / footer triple: an optional header (title,
subtitle, `[mmPageActions]`) and a scrolling content area, no footer. Import
`MM_PAGE` (component + slot directives); the title defaults to heading level 2
and the header is a plain `<div>`. See
[`src/lib/page/README.md`](./src/lib/page/README.md).

```html
<mm-page pageTitle="Adapters" pageSubtitle="12 registered">
  <div mmPageActions><button kendoButton themeColor="primary">New adapter</button></div>
  <mm-list-view …></mm-list-view>
</mm-page>
```

## Theme tokens (overridable CSS variables)

`@include octo.theme()` emits the "Deep Sea" token set on `:root` (dark
default, light via `prefers-color-scheme` or `data-theme="light"`); source:
`src/lib/runtime-browser/styles/_theme.scss`. Hosts may override any of these
custom properties after the include. All `--theme-*` names of the former
theme are kept; tokens marked *new* were added in AB#5519.

| Group | Tokens |
|---|---|
| Surfaces | `--theme-bg-app`, `--theme-bg-app-end`, `--theme-bg-surface`, `--theme-bg-elevated`, `--theme-bg-overlay`, `--theme-bg-input`, *new:* `--theme-bg-sunken`, `--theme-bg-selected`, `--theme-bg-hover` |
| Text | `--theme-text-primary`, `--theme-text-secondary`, `--theme-text-muted`, `--theme-text-on-accent`, `--theme-text-accent`, *new:* `--theme-text-code` |
| Borders | `--theme-border-subtle`, `--theme-border-strong`, `--theme-border-divider` (= subtle), *new:* `--theme-border-default`, `--theme-focus-ring` (a `box-shadow` value) |
| Accent / AI (*new*) | `--theme-accent`, `--theme-accent-hover`, `--theme-accent-subtle`, `--theme-accent-2`, `--theme-ai`, `--theme-ai-subtle` |
| Status | `--theme-status-success`, `-warning`, `-error`, `-info`, *new:* `--theme-status-neutral`, `--theme-status-{success,warning,error,info,neutral}-subtle` |
| Effects | `--theme-shadow-panel`, `--theme-shadow-popup`; `--theme-glow-primary`, `--theme-glow-accent` (both `none`); `--theme-gradient-page`, `--theme-gradient-header`, `--theme-accent-bar`, `--theme-accent-line`, `--theme-panel-rule` (now flat colours) |
| Charts | `--theme-chart-1` … `--theme-chart-8` |
| Ink overlays | `--theme-ink-02` … `--theme-ink-70` (text colour at n % — flips with the theme) |
| Typography (*new*, theme-invariant) | `--theme-font-display` (Montserrat), `--theme-font-ui` (Roboto), `--theme-font-mono` (Roboto Mono) |
| Spacing (*new*) | `--theme-space-1` … `--theme-space-8` (4 px grid: 4, 8, 12, 16, 20, 24, 28, 32 px) |
| Radius (*new*) | `--theme-radius-xs` 2 px (chips), `-sm` 4 px (buttons, inputs), `-md` 6 px (cards, panels), `-lg` 8 px (dialogs, popovers) |
| Motion (*new*) | `--theme-motion-fast` 120 ms, `--theme-motion-base` 200 ms, `--theme-motion-easing`; both durations become `0ms` under `prefers-reduced-motion: reduce` |

Legacy aliases (AB#5526 phase 2): only `--lcars-font-primary` →
`--theme-font-display`, `--lcars-font-mono` → `--theme-font-mono` and
`--lcars-transition-fast` → `--theme-motion-fast` + easing remain, kept for the
Meshmakers App until it migrates. All other `--lcars-*` variables (glows,
button bases, input focus, radii, panel tokens, `--lcars-transition-normal`)
were deleted — use the `--theme-*` tokens.

Body text: `octo.styles()` sets `body { font-family: var(--theme-font-ui) }`
(Roboto) since AB#5526; `h1`–`h3`, page and dialog titles, `mm-page` titles and
KPI numbers use `--theme-font-display` (Montserrat 600).

### Component styling in `octo.styles()` (Deep Sea, AB#5526)

- **Buttons are flat**: primary = `--theme-accent` with `--theme-text-on-accent`
  (hover `--theme-accent-hover`), base = `--theme-bg-elevated` with a
  `--theme-border-default` hairline (hover `--theme-bg-hover` +
  `--theme-border-strong`), outline/flat variants transparent; error =
  `--theme-status-error`. Sentence case, `--theme-font-ui`, `--theme-radius-sm`,
  keyboard focus `--theme-focus-ring`. Both themes use the same rules, so the
  former light-only button overrides are no-ops.
- **No decoration**: no gradients (sliders included), glows, pulses, scanlines
  or text-shadows; grid headers, tabs (Kendo and dockview), process designer
  palette/inspector headers, dialog titles and context menus are sentence case
  in `--theme-font-ui` (the only uppercase left is the avatar initials); popups,
  dialogs and menus use `--theme-bg-overlay` + `--theme-border-default` +
  `--theme-shadow-popup`; the drawer is flat `--theme-bg-elevated`.
- **`theme-overrides()`**: `light-theme-surface-overrides` was reduced to what
  the tokens cannot express (the old light card, `#d7ebe5` table band, drawer
  and app-bar treatments are gone — both themes agree now). It also emits a
  sentence-case rule (`html:root .k-label, kendo-label, .section-title`) that
  outranks host component styles in both themes.
- **Legacy LCARS page classes — kept only for the Meshmakers App** (AB#5526
  phase 2; the Refinery Studio no longer uses them): `.lcars-page-header`,
  `.page-title` / `.title-prefix` / `.title-main`, `.header-content` and
  `.lcars-content-panel` (surface card, with its `.k-grid` rule) keep a neutral
  Deep Sea definition; `.lcars-header-accent`, `.lcars-header-line`,
  `.panel-accent-top/-bottom`, `.lcars-footer` and `.footer-*` render nothing
  (`display: none`). Everything else was deleted: `.header-stats`,
  `.stat-badge`, `.lcars-panel`, `.lcars-panel-asymmetric`, `.lcars-header-bar`,
  `.lcars-divider`, `.lcars-text-*`, `.lcars-bg-*`, `.lcars-border-mint`, the
  glow/scanline/pulse utilities, and the `_lcars-button.scss`,
  `_lcars-flat-btn.scss` and `_lcars-input.scss` mixin files (now the internal
  `_button.scss` / `octo-button`, `_flat-button.scss` / `flat-button` and
  `_field-input.scss` / `field-input`). New pages use `<mm-page>`.

Deviations from concept §6.2 (contrast-driven): light `--theme-text-accent` /
`--theme-accent` `#2c7d6d` (concept `#2e8473`, 4.16:1 on the light canvas →
4.55:1), light `--theme-accent-hover` `#24685a` (concept `#266f61`),
`--theme-text-muted` dark `#77869c` (concept `#687890`) and light `#657189`
(concept `#75829a`), both ≥ 4.5:1 on `--theme-bg-input`. The Kendo bridge points `--kendo-color-primary`,
`--kendo-color-surface(-alt)`, `--kendo-color-border`, `--kendo-color-base*`,
`--kendo-border-radius-*` and `--kendo-font-family` at these tokens.

Fonts are not bundled: the host loads Montserrat, Roboto and Roboto Mono
(the Refinery Studio does so via Google Fonts in `index.html`).

## Translations (en/de)

octo-ui ships English and German texts as package assets: `i18n/en.json` and `i18n/de.json`
(namespace `MM.OCTO_UI.*`, copied into the package by `ng-package.json` → `assets`). The library has
no translation framework dependency; it asks the host through the shared-ui hook `MM_TRANSLATE` /
`MM_LANGUAGE` (see `shared-ui/docs/i18n.md`).

**Host wiring.** Copy the package files into the app's assets and merge them under the app's own
translation file (the app wins), then provide `MM_TRANSLATE` and `MM_LANGUAGE`. Refinery Studio:
`angular.json` asset `node_modules/@meshmakers/octo-ui/i18n` → `/i18n/octo-ui`, plus `'octo-ui'` in
`LIB_TRANSLATION_PACKAGES`. A host that provides nothing (e.g. the meshmakers-app today) keeps the
English defaults unchanged.

**Resolution order** of a text (per member):

1. the host's override for that component — the `messages` input, route data `messages` of
   `entityFormRoutes()`, or the `RUNTIME_BROWSER_MESSAGES` token (unchanged API, D5);
2. the host's translation of the key through `MM_TRANSLATE` — a key in the host's own file wins over
   the same key of the package file, so a host overrides single library texts;
3. the English default (`DEFAULT_ENTITY_FORMS_MESSAGES`, `DEFAULT_RUNTIME_BROWSER_MESSAGES`).

**Keys.** `MM.OCTO_UI.ENTITY_FORMS.<member>` for every member of `EntityFormsMessages`
(`entityFormsMessageKey()`), `MM.OCTO_UI.RUNTIME_BROWSER.<member>` for every text member of
`RuntimeBrowserMessages` (`runtimeBrowserMessageKey()`), and `MM.OCTO_UI.RUNTIME_BROWSER.<group>.<member>` for
the nested text groups `dragDrop`, `binaryReference`, `referencePreview` and `attributeField`
(`RUNTIME_BROWSER_TEXT_GROUPS`, `runtimeBrowserGroupMessageKey()`; a host override of such a group is merged member
by member). Their placeholders keep the `{name}` form
of the `*_MESSAGES` defaults. `en.json` mirrors the TS defaults key by key (spec
`entity-forms.i18n.spec.ts`, `runtime-browser.i18n.spec.ts`): change both together.

**Selectors, filter editor, property grid, data point mappings.** These components resolve their texts with
`injectOctoUiTexts(area, defaults, overrides?)` (`src/lib/texts/octo-ui-texts.ts`), a signal over
`MM.OCTO_UI.<AREA>.<member>`:

| Area | Defaults | Components |
|---|---|---|
| `ATTRIBUTE_SELECTOR` | `DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES` | attribute selector and attribute sort selector dialogs (+ services' window titles) |
| `CK_TYPE_SELECTOR_DIALOG` | `DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES` | CK type selector dialog and its window title / titlebar tooltips |
| `CK_TYPE_SELECTOR_INPUT` | `DEFAULT_CK_TYPE_SELECTOR_INPUT_MESSAGES` | CK type autocomplete input |
| `ENTITY_SELECTOR` | `DEFAULT_ENTITY_SELECTOR_MESSAGES` | entity selector dialog |
| `FIELD_FILTER_EDITOR` | `DEFAULT_FIELD_FILTER_EDITOR_MESSAGES` | field filter editor (incl. operator names) |
| `PROPERTY_GRID` | `DEFAULT_PROPERTY_GRID_MESSAGES` | property grid, value display, record detail dialog (incl. the record header count `recordPropertiesOne` / `recordPropertiesMany` and the record count of its title, numbers in the format locale, AB#11208), system property names of `PropertyConverterService` |
| `DATA_POINT_PICKER` | — (`mmT` fallback) | data point picker |
| `MAPPING_COVERAGE_TREE` | `DEFAULT_MAPPING_COVERAGE_TREE_MESSAGES` | mapping coverage tree (coverage and orphan tabs, validation, generation and backup bars, status and error texts) |
| `MAPPING_DIALOGS` | `DEFAULT_MAPPING_DIALOGS_MESSAGES` | mapping edit and bulk mapping dialogs (+ services' window titles) |
| `DATA_MAPPING_OVERVIEW` | `DEFAULT_DATA_MAPPING_OVERVIEW_MESSAGES` | data point mapping overview grid, detail panel and validation messages |
| `TENANT_SWITCHER` | `DEFAULT_TENANT_SWITCHER_MESSAGES` | tenant switcher badge and popup |
| `RUNTIME_ENTITY_VARIABLE_DIALOG` | `DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES` | runtime entity variable dialog, its window title and the column headers of its entity search dialog (passed to `RuntimeEntityDialogDataSource` as a function, so an open search dialog relabels on a switch) |

Hints that show technical names as `<code>` keep them out of the translation as `{placeholders}`;
`octoUiTextSegments(text, values)` splits the text so the template renders the values as code.

Order: a `messages` input (where the component has one) wins, then the host's translation, then
the English default; existing `messages` inputs keep working. The CK value type names in the type
filters and boolean literals stay untranslated. `PropertyConverterService` translates the names and
descriptions of system properties when it converts an entity (a language switch shows on the next
conversion); everything else follows a switch at once. Spec: `src/lib/texts/octo-ui-texts.spec.ts`.

**Tree navigation settings** (entry point `tree-navigation-settings`): `MM.OCTO_UI.TREE_NAVIGATION_SETTINGS.<member>`
for every member of `TreeNavigationSettingsMessages` (`treeNavigationSettingsMessageKey()`,
`injectTreeNavigationSettingsMessages()`). The `messages` input now takes a partial table: a member set there wins,
the rest follows the host language. Spec: `tree-navigation-settings.i18n.spec.ts`.

**Not translated on purpose** (marked `i18n-raw-ok`): the technical identifier names of `mm-entity-id-info`
(`RtId`, `CkTypeId`, ...), developer-facing errors of the branding data source and the GraphQL data source.

**Seeded entity forms.** `MM.OCTO_UI.ENTITY_FORM_LABELS.<form key>.<kind>[.<key>]` holds the texts of
the entity forms platform-services seeds (26 forms); the default `ENTITY_FORM_LABEL_RESOLVER`
translates a seeded text while it is unchanged. Details: `entity-forms/README.md`, "Seeded form texts".

**Language switch.** The components resolve their texts in a `computed()` that reads `MM_LANGUAGE`
(`injectEntityFormsMessages()`, `injectRuntimeBrowserMessages()`), so an open form or browser
relabels without a reload; form controls are not rebuilt and unsaved input stays. The runtime browser
tree takes its texts (models root, paging entries) and the name of the built-in perspective from the
messages too: a switch writes them into the data source and fetches the tree roots again
(`runtime-browser-tree-texts.ts`, spec `runtime-browser-tree-texts.spec.ts`).

**Checks.** `npm run i18n:check` (part of `npm run lint`) checks en/de parity, placeholders, the
`MM.OCTO_UI.` namespace, that every `MM.OCTO_UI.*` literal in the code exists in `en.json`, and the
library raw-string ratchet (`scripts/i18n-raw-strings.baseline.json`, see
`shared-ui/docs/i18n.md`).

## Secondary Entry Points

Heavy admin editors live in their own entry points so apps that do not use them keep the
primary bundle small. Each one imports only the public API of `@meshmakers/octo-ui`.

| Entry point | Contents |
|-------------|----------|
| `@meshmakers/octo-ui/branding` | Branding services, `provideOctoBranding`, theme switcher |
| `@meshmakers/octo-ui/branding-settings` | Branding settings page (`BRANDING_ROUTES`) |
| `@meshmakers/octo-ui/tree-navigation-settings` | Editor for `System.UI/TreeNavigationConfiguration` |
| `@meshmakers/octo-ui/entity-forms` | Form-driven entity list / create / edit pages (`<mm-entity-page>`, `<mm-entity-list>`, `<mm-entity-form>`, `entityFormRoutes()`), driven by `System.UI/EntityForm` — see [`entity-forms/README.md`](./entity-forms/README.md) |

## Build

```bash
# From frontend-libraries directory
npm run build:octo-ui
```

## Test

```bash
npm run test:octo-ui
```

## Lint

```bash
npm run lint:octo-ui
```
