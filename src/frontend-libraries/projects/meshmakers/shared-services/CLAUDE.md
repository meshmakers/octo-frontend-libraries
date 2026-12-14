# shared-services Library Guidelines

## Overview

The `@meshmakers/shared-services` library provides common Angular services for messaging, navigation, breadcrumbs, and HTTP error handling. It is a foundational library used by all OctoMesh frontend applications.

## Build Commands

```bash
# From frontend-libraries directory
npm run build:shared-services

# Run tests
npm run test:shared-services

# Run lint
npm run lint:shared-services
```

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, CLAUDE.md, docs/README.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests

## Project Structure

```
src/lib/
├── services/                          # Core services
│   ├── message.service.ts             # Notification messages
│   ├── app-title.service.ts           # Application title
│   ├── bread-crumb.service.ts         # Breadcrumb navigation
│   ├── command.service.ts             # Drawer navigation
│   ├── command-base.service.ts        # Navigation base class
│   ├── command-settings.service.ts    # Navigation configuration
│   ├── component-menu.service.ts      # Context menus
│   └── error-message.utils.ts         # Error message transformation
├── shared/
│   └── mm-http-error-interceptor.service.ts
├── models/                            # TypeScript interfaces
├── data-sources/                      # Data source interfaces
├── options/                           # Configuration classes
└── compat/                            # Backward compatibility exports
```

## Key Patterns

### Provider Function

The library provides `provideMmSharedServices()` for standalone Angular app configuration:

```typescript
import { provideMmSharedServices } from '@meshmakers/shared-services';

export const appConfig: ApplicationConfig = {
  providers: [provideMmSharedServices()]
};
```

### CommandSettingsService Extension

Applications define navigation by extending `CommandSettingsService`:

```typescript
@Injectable({ providedIn: 'root' })
export class MyCommandSettingsService extends CommandSettingsService {
  override get commandItems(): CommandItem[] {
    return [
      { id: 'home', type: 'link', text: 'Home', link: '/' },
      { id: 'sep', type: 'separator' },
      { id: 'settings', type: 'link', text: 'Settings', link: '/settings' }
    ];
  }
}
```

### Breadcrumb Route Configuration

Routes define breadcrumbs via `data.breadcrumb` with `{{param}}` template syntax:

```typescript
{
  path: 'users/:userId',
  data: {
    breadcrumb: [
      { label: 'Users', url: '/users' },
      { label: '{{userName}}', url: ':userId' }
    ]
  }
}
```

Labels are updated at runtime via `BreadCrumbService.updateBreadcrumbLabels({ userName: 'John' })`. A placeholder the data does not fill shows an ellipsis (`…`), as on the first build, never the raw `{{param}}`.

### Component Menu Route Configuration

Routes define context menus via `data.navigationMenu`:

```typescript
{
  path: 'editor',
  data: {
    navigationMenu: [
      { id: 'save', type: 'link', text: 'Save', onClick: async () => { ... } }
    ]
  }
}
```

### Error Message Transformation

`MessageService` transforms known error patterns into user-friendly messages. Currently handles:
- MongoDB E11000 duplicate key errors

### HTTP Error Interceptor

`MmHttpErrorInterceptor` handles:
- **Status 0**: Network connectivity errors (host callback `ON_CONNECTION_LOST`, else a toast).
  Exempt: URLs ending in `/health` and requests marked **optional** (below)
- **Status 403**: Access-denied toast. When the body carries a string `message` — the tenant
  authorization middleware names its denial reason that way since AB#5227 (e.g. "tenant does not
  exist any more, re-create it first" on a restore into a deleted tenant) — that message is shown
  instead of the generic text, which reads as a permission problem it often is not.
- **Status 403 with a problem body (RFC 9457, `application/problem+json`)**: the problem text is
  shown once instead of the generic access-denied text (AB#7969). Identity refuses role changes this
  way: `{ status: 403, title, code }` with `code` = `self-grant` / `role-not-held`. The text is the
  `title` when the body carries the `code` extension, otherwise the `detail`; a default ASP.NET
  problem without `code` and `detail` (title = bare reason phrase "Forbidden") keeps the generic text.
  A body counts as a problem when it has a numeric `status` or a string `type`/`code`.
  **A 409 problem is not reported** (unchanged): its caller shows it — identity's `last-administrator`
  / `built-in-role` refusals on the Studio pages, the CK upgrade guard's `CK_UPGRADE_BLOCKED` in its
  own dialog.
- **Status 400 with `ApiErrorDto`**: Parses structured error response with details
- **Status 409 with a message body**: same rendering as 400

The 409 branch matches on the **message**, not on `statusCode`, and that is deliberate:
`OperationFailedErrorDto` hardcodes `HttpStatusCode.BadRequest` into its serialized body even when the
response is a 409, so a conflict can never satisfy the `statusCode`-based 400 check. Without the extra
branch a conflict rendered nothing at all — which is how a rejected tenant creation reached the user
as a silent failure (AB#4762). Fixing the DTO's hardcoded status would be the tidier root cause but is
a cross-cutting SDK change touching every error path in the platform.

`showErrorWithDetails(message, details)` takes the toast **headline first**: the first argument
becomes the visible toast text, the second the expandable details. The interceptor passes
`(apiError.message, details)` — swapped arguments rendered a blank headline for every body without a
details list, which is every `OperationFailedErrorDto`.

The interceptor runs **before** any `catch` of the caller and cannot know whether the caller will
handle the error, so it always reports the cases above. A caller that shows its own error toast
must therefore ask `MmHttpErrorInterceptor.reportsToUser(error)` first and stay silent when it
returns `true` — otherwise the user gets the same reason twice, in two Kendo position groups that
overlap instead of stacking (the 409 of the capability disable guards made this visible, AB#4255).
The predicate and `intercept` share one private classification, so they cannot drift apart.
For a 403 problem body with a readable text `reportsToUser` is `true`, so a page that follows this
rule shows the server's sentence exactly once (the interceptor's toast) instead of "Access denied"
plus its own "Failed to …" (AB#7969). For a status the request marked as caller-handled
(`MM_CALLER_HANDLED_STATUSES`) it is `false`: the interceptor stayed silent, so the caller must speak.

#### Optional requests (`MM_OPTIONAL_REQUEST`, AB#6619)

Status 0 means "no HTTP answer at all" — a CORS rejection or a blocked preflight looks exactly like
a dead backend. A probe or widget read the page can do without (e.g. Signal channel detection on the
tenant start page) must not take the whole app down with the connection-lost overlay. Mark such a
request:

```ts
http.get(url, { context: new HttpContext().set(MM_OPTIONAL_REQUEST, true) });
```

A status-0 failure of a marked request is neither reported to `ON_CONNECTION_LOST` nor toasted; it is
rethrown (the caller degrades locally) and logged once with `console.debug`. Real HTTP answers (403,
400, 409) are still reported as usual, and a 404 never was. Only mark calls that are clearly optional:
the host's main calls (configuration, health, GraphQL) stay unmarked so a real outage still raises the
overlay. Do not send `Pragma` on requests — `Cache-Control: no-cache, no-store` is enough, and every
extra request header must be in the ingress's static CORS allow-list.

### Stale-Chunk Recovery (`provideStaleChunkRecovery()`)

`StaleChunkErrorHandler` is an `ErrorHandler` that recognises errors caused by a server-side bundle redeploy while a tab was idle — the typical symptoms are `Loading chunk … failed`, `Failed to fetch dynamically imported module`, and `JIT compiler unavailable` (Angular falls back to JIT when an AOT lazy chunk can't be located). When such an error is detected the handler reloads the page once; a `sessionStorage` guard (`octo_stale_chunk_reload_at`, 30 s window) prevents infinite reload loops if the error keeps recurring on the fresh bundle. All other errors are delegated to Angular's default handler.

Register it explicitly in the host's root providers (it is **not** included in `provideMmSharedServices()` to keep the library non-invasive):

```ts
import { provideStaleChunkRecovery } from '@meshmakers/shared-services';

export const appConfig: ApplicationConfig = {
  providers: [
    provideStaleChunkRecovery(),
    // ... other providers
  ],
};
```

## Backward Compatibility Layer (compat/)

The `compat/` directory exports legacy types for older compiled libraries that import from `@meshmakers/shared-services`:

| Export | Purpose |
|--------|---------|
| `DataSourceBase` | Legacy data source base class |
| `IsoDateTime` | UTC/local date conversion utilities |
| `QrCodeScannerService` | BarcodeDetector API wrapper |
| `ErrorMessage` | Legacy error model |
| `AutoCompleteDataSource` | Legacy autocomplete interface |
| `BreadcrumbService` | Alias for `BreadCrumbService` (different casing) |

These exist for backward compatibility only. New code should use the primary exports.

## Dependencies

- **Angular 22** (core, common/http, router)
- **RxJS** (Observable patterns)
- **@progress/kendo-angular-layout** (DrawerItem interface)
- **@progress/kendo-angular-menu** (MenuItem interface)
- **@progress/kendo-angular-navigation** (BreadCrumbItem interface)
- **@progress/kendo-svg-icons** (SVGIcon type)
