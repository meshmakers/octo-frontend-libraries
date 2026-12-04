# Runtime Browser Component

## Description

The Runtime Browser component (`mm-runtime-browser`) provides a hierarchical view for browsing Construction Kit models, types, and runtime entities. It displays a tree structure in the left pane with entity details in the right pane. Users can navigate to entities, create new entities, edit existing ones, and use the "Goto Entity" feature for direct navigation.

For navigation details (Goto Entity, toolbar actions), see [NAVIGATION_USAGE.md](./NAVIGATION_USAGE.md).

## Basic Usage

```html
<mm-runtime-browser></mm-runtime-browser>
```

With custom messages (internationalization):

```html
<mm-runtime-browser [messages]="runtimeBrowserMessages" />
```

## Create filter (`createBaseTypes`)

The create action offers the types derived from a base type: by default the Basic tree types
(`DEFAULT_RUNTIME_BROWSER_CREATE_BASE_TYPES`: `Basic/Tree` at root level, `Basic/TreeNode` below the
selected node, linked to it through the `parent` association). A tenant without the Basic model gets
an empty type list with that default, so pass `null` there: the type selector then lists every
non-abstract type of the tenant (with its search and model filter), and the new entity is created at
root level without a parent association.

```html
<!-- Tenant without the Basic model -->
<mm-runtime-browser [createBaseTypes]="null" />

<!-- Own tree types (CK type ids of your model) -->
<mm-runtime-browser [createBaseTypes]="{ root: '<Model>/Site', child: '<Model>/Area' }" />
```

Routed pages (`RuntimeBrowserPageComponent`) read the value from the token
`RUNTIME_BROWSER_CREATE_BASE_TYPES`; provide it on the route, e.g.
`{ provide: RUNTIME_BROWSER_CREATE_BASE_TYPES, useValue: null }` (the demo app does this in
data-app mode).

With `null` the entity is created at root level even when a tree node is selected, also in a tenant
that has the Basic model: the generic data app is a flat browser of the tenant's model. Apps that
place new entities in the Basic tree keep the default.

## Themes

The runtime-browser styles are **independent from Kendo** and work with any Kendo theme already imported by your app. When Kendo is present, the styles apply LCARS-themed overrides via CSS variables.

### Style entry points

| Scenario | Import | Description |
|----------|--------|-------------|
| **Kendo already imported** (e.g. in `styles.scss`) | `@meshmakers/octo-ui/styles` | Base styles only. Uses your Kendo theme and applies LCARS overrides. |
| **Kendo not imported** | `@meshmakers/octo-ui/lib/runtime-browser/styles/with-kendo` | Includes Kendo Material theme + LCARS overrides. |

### Applying the theme

In your component that hosts `mm-runtime-browser`:

```scss
@use "@meshmakers/octo-ui/styles" as octo;

:host {
  @include octo.variables();
  // Optional: override theme variables
  --octo-mint: #007dc5 !important;
  --deep-sea: #ffffff !important;
}

.browser-container ::ng-deep {
  @include octo.styles();
}
```

### Overridable CSS variables

To adjust the look & feel to match your CI, override the following CSS variables at the root of your application:

- `--octo-mint: <color> !important;`
- `--neo-cyan: <color> !important;`
- `--indigogo: <color> !important;`
- `--toffee: <color> !important;`
- `--bubblegum: <color> !important;`
- `--lilac-glow: <color> !important;`
- `--royal-violet: <color> !important;`
- `--ash-blue: <color> !important;`
- `--iron-navy: <color> !important;`
- `--deep-sea: <color> !important;`
- `--surface-elevated: <color> !important;`
- `--octo-text-color: <color> !important;`

## Internationalization

The component does **not** load translations internally. Host applications must supply `RuntimeBrowserMessages` via the `messages` input.

### Option 1: English defaults

Use `DEFAULT_RUNTIME_BROWSER_MESSAGES` from `@meshmakers/octo-ui` for English:

```typescript
import { DEFAULT_RUNTIME_BROWSER_MESSAGES } from '@meshmakers/octo-ui';

@Component({
  template: `<mm-runtime-browser [messages]="messages" />`,
})
export class MyComponent {
  protected readonly messages = DEFAULT_RUNTIME_BROWSER_MESSAGES;
}
```

### Option 2: Translated messages via @ngx-translate

Build translated messages using your app's translation system (e.g. [@ngx-translate/core](https://www.npmjs.com/package/@ngx-translate/core)):

```typescript
import { RuntimeBrowserMessages } from '@meshmakers/octo-ui';
import { TranslateService } from '@ngx-translate/core';

export function buildRuntimeBrowserMessages(
  translate: TranslateService
): RuntimeBrowserMessages {
  const t = (key: string, fallback: string) => {
    const value = translate.instant(key);
    return value && value !== key ? value : fallback;
  };
  return {
    title: t('RuntimeBrowser_Title', 'Runtime Browser'),
    badgeLabel: t('RuntimeBrowser_BadgeLabel', 'Entities & Data'),
    // ... map all RuntimeBrowserMessages keys to translation keys
  };
}

@Component({
  template: `<mm-runtime-browser [messages]="messages()" />`,
})
export class MyComponent {
  private readonly translate = inject(TranslateService);
  protected readonly messages = computed(() =>
    buildRuntimeBrowserMessages(this.translate)
  );
}
```

### Option 3: Route provider (routed pages)

With `createRuntimeBrowserRoutes`, provide the messages once for the browser page and the entity
detail page: `providers: [{ provide: RUNTIME_BROWSER_MESSAGES, useFactory: () => myMessages() }]`.
The helper gives its `providers` to both routes; `EntityDetailComponent` reads the token when no
`messages` input is set. Nested texts go in the same object: `listView` (the entity lists of a
type), `propertyGrid` (the attribute table). Texts shown only in particular states:
`noEntitiesOfType` / `noEntitiesOfTypeText` (the empty state of a type without entities, an
`mm-empty-state` in the entity list) and `ckModelsRoot` (the label of the models root node). An empty
`title` leaves the `mm-page` header out, for a page inside a space shell that already shows the title.

### App configuration

Ensure `provideOctoUi()` is included in your app config:

```typescript
import { provideOctoUi } from '@meshmakers/octo-ui';

export const appConfig: ApplicationConfig = {
  providers: [
    provideOctoUi(),
    // ... other providers
  ],
};
```

### Translation assets (angular.json)

If using translations from `@meshmakers/octo-ui` i18n files, add to your `angular.json`:

```json
"assets": [
  {
    "glob": "**/*.json",
    "input": "node_modules/@meshmakers/octo-ui/i18n",
    "output": "/octo-ui/i18n"
  }
]
```
