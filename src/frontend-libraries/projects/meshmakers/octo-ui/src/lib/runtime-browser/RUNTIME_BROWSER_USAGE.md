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

## Creating entities

The toolbar's Create opens the create form; its type picker (and the picker's Advanced Search) offers the types that
fit the selected tree entry (`runtime-browser-create-context.ts`):

| Selected entry | Types offered | Parent of the new entity |
|---|---|---|
| An entity of type `Basic/Tree`, `Basic/TreeNode` or a type derived from them (e.g. a city or an asset) | non-abstract types derived from `Basic/TreeNode` | the selected entity (role `parent`) |
| Anything else: nothing, a CK model or type node, an entity of another type | non-abstract types derived from `System/Entity`, except the types of `System` and every model below it (`System.Ui`, `System.Ai`, ...) | none (root level) |

So a data model whose types derive from `System/Entity` and not from the Basic tree can be entered in any app that
embeds the Runtime Browser. Such an entity is no tree root, so after the create the browser opens its detail view
(route `entity/<id>`) instead of leaving the user in a tree that does not show it; a child and a new tree root
(the tree type or a type derived from it) stay in the refreshed spatial tree. Create is disabled while it reads the
Basic tree types from the tenant.

The `System` exclusion is a UI filter (input `excludedCkModels` of `mm-ck-type-selector-input`), not an authorization
boundary: whether a user may create an entity of a type is decided by the server. The detail route needs the role
`AdminPanelManagement`. When the type query fails, the picker shows the error (message key `loadError` of
`ckTypeSelectorInput`) instead of an empty list.

Known limitation: at root level the picker also lists the Basic tree node types (they derive from `System/Entity`);
such a node created without a parent is not shown by the spatial perspective, whose roots are the tree
entities. Select a tree entry first to create a node below it. The rule which new entity stays in the tree holds for
the spatial perspective; with another perspective active, a new tree root is not opened either, although that
perspective may not show it.

### Required relations

The server refuses an entity whose type has an outbound association with multiplicity `One` unless the create
statement also creates that association. So once a type is chosen, the create form reads its outbound roles
(`RequiredAssociationService.requiredRolesOf`) and shows one required field per such role, under "Required
relations". Each field lists the entities of the role's target type, derived types included (at most
`ASSOCIATION_CANDIDATE_LIMIT`, sorted by the tree's label rule, `entityDisplayName`), and Save sends the chosen entity as
association of the same statement, with the outbound navigation property in lowerCamelCase as role name (e.g.
`Parent` gives `parent`).

- Save stays disabled while a required relation is empty; the field shows a message naming the relation once it was
  left or Save was tried, and a line above Save lists the missing relations.
- If the roles cannot be read, the form shows an error and Save stays disabled. A field whose entities cannot be read,
  or whose target type has no entity yet, says so.
- With a selected Basic tree entry the parent link is set as before, so the parent-child role is not asked again.
  Without a tree parent it is a required relation like any other.
- A selected entity that is no Basic tree entry is the context of the create: every required relation whose target
  type is its type or a base type of it is preset to it (the picker still offers every type).

**Add related entity.** The entity detail page (`mm-entity-detail`) has the action "Add related entity". It opens the
browser route with the query parameter `createRelatedTo=<encoded entity id>`; the browser opens Create with that entity
as context and replaces the type picker by a list of the types that can be related to it: the origins of the inbound
associations of its type and their non-abstract derived types, without the `System` models and without roles whose
origin is `System/Entity` (such as `System/Related`). The parameter is removed from the URL once read.

Message keys: `requiredRelations`, `relatedTo`, `requiredRelationPlaceholder`, `requiredRelationMissing`,
`missingRequiredRelations`, `requiredRelationsLoading`, `requiredRelationsLoadFailed`, `noRelationCandidates`,
`relationCandidatesTruncated`, `relationCandidatesLoadFailed`, `addRelatedEntity`, `noRelatedTypes`,
`relatedTypesLoadFailed` (English defaults in `DEFAULT_RUNTIME_BROWSER_MESSAGES`).

Known limitations: a relation lists at most `ASSOCIATION_CANDIDATE_LIMIT` entities (the dropdown filters within them;
the context entity is always listed). Optional relations (multiplicity `ZeroOrOne`, `N`) are not part of the create
form; they are set after the create.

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
