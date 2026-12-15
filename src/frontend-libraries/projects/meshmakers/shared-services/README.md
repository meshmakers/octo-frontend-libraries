# @meshmakers/shared-services

Angular library providing common application services for messaging, navigation, breadcrumbs, and HTTP error handling.

Part of the [@meshmakers](https://www.npmjs.com/org/meshmakers) package ecosystem.

## Build & Test

```bash
# Build
npm run build:shared-services

# Lint
npm run lint:shared-services

# Run tests
npm run test:shared-services
```

## Architecture

```
shared-services/
├── src/
│   ├── public-api.ts
│   └── lib/
│       ├── services/
│       │   ├── message.service.ts          # Notification messages
│       │   ├── app-title.service.ts        # Application title management
│       │   ├── bread-crumb.service.ts      # Breadcrumb navigation
│       │   ├── command.service.ts           # Drawer navigation
│       │   ├── command-base.service.ts      # Navigation base class
│       │   ├── command-settings.service.ts  # Navigation configuration base
│       │   ├── component-menu.service.ts    # Component context menus
│       │   └── error-message.utils.ts       # Error message transformation
│       ├── shared/
│       │   └── mm-http-error-interceptor.service.ts  # HTTP error handling
│       ├── models/
│       │   ├── notification-message.ts      # Message model
│       │   ├── commandItem.ts               # Navigation item model
│       │   ├── breadCrumbData.ts            # Breadcrumb model
│       │   ├── breadCrumbRouteItem.ts       # Route breadcrumb config
│       │   ├── pagedResultDto.ts            # Paged result DTO
│       │   ├── treeItemData.ts              # Tree node model
│       │   ├── apiErrorDto.ts               # API error model
│       │   └── failedDetailsDto.ts          # Error details model
│       ├── data-sources/
│       │   └── entity-select-data-source.ts # Entity autocomplete interface
│       ├── options/
│       │   └── commandOptions.ts            # Command configuration
│       └── compat/                          # Backward compatibility
│           ├── data-source-base.ts          # Legacy DataSourceBase
│           ├── iso-date-time.ts             # Legacy date utilities
│           ├── qr-code-scanner.service.ts   # QR code scanner
│           ├── error-message.ts             # Legacy error model
│           └── auto-complete-data-source.ts # Legacy autocomplete
```

## Services

| Service | Description |
|---------|-------------|
| `MessageService` | User-facing notifications (error, warning, info, success) with error history |
| `AppTitleService` | Reactive application title management |
| `BreadCrumbService` | Automatic breadcrumb generation from route configuration |
| `CommandService` | Drawer navigation management with Kendo DrawerItem integration |
| `CommandSettingsService` | Base class for application navigation configuration |
| `ComponentMenuService` | Component-level context menus from route data |

## Interceptors

| Interceptor | Description |
|-------------|-------------|
| `MmHttpErrorInterceptor` | Handles HTTP errors (network errors, 403 access denied, API 400/409 errors with details, 403 `application/problem+json` refusals shown with their `title`/`detail`); callers that show their own error toast check `MmHttpErrorInterceptor.reportsToUser(error)` first |

## Translation assets

The package ships `i18n/en.json` and `i18n/de.json` (namespace `MM.SHARED_SERVICES.*`). shared-services builds
before shared-ui and has no translation dependency: the generic toasts of `MmHttpErrorInterceptor` (backend not
reachable, access denied, request rejected) come from the optional token `SHARED_SERVICES_MESSAGES`
(`SharedServicesMessages`, every member optional; English defaults `DEFAULT_SHARED_SERVICES_MESSAGES`, mirrored in
`en.json`). A message the server sends (problem title, the middleware's denial reason, an API error message) is
always shown as sent; the texts are only the fallbacks. The token takes a messages object (plain or with getters)
or a function / signal; it is read when a toast is shown, so a language switch applies to the next toast.

```ts
{ provide: SHARED_SERVICES_MESSAGES, useFactory: () => {
    const translate = inject(TranslateService);
    return liveMessages(SHARED_SERVICES_MESSAGE_KEYS, (k) => translate.instant(k) as string);
} }
```

Without the token the texts stay English. Spec: `src/lib/shared/shared-services-messages.spec.ts`.

## Models

| Model | Description |
|-------|-------------|
| `NotificationMessage` | Message with level, message, details, timestamp |
| `CommandItem` | Navigation item with link/href/onClick, visibility, children |
| `BreadCrumbRouteItem` | Route breadcrumb config with label/url/icon |
| `BreadCrumbData` | Kendo-compatible breadcrumb item |
| `PagedResultDto` | Paginated result with skip/take/totalCount/list |
| `TreeItemData` | Tree node interface |
| `EntitySelectDataSource` | Interface for entity autocomplete data sources |

## Quick Start

```typescript
// app.config.ts
import { provideMmSharedServices, MmHttpErrorInterceptor } from '@meshmakers/shared-services';
import { HTTP_INTERCEPTORS } from '@angular/common/http';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMmSharedServices(),
    { provide: HTTP_INTERCEPTORS, useClass: MmHttpErrorInterceptor, multi: true }
  ]
};
```

## Detailed Documentation

See [docs/README.md](docs/README.md) for complete API reference with usage examples for all services.

## Dependencies

- **Angular 21** (core, common/http, router)
- **RxJS** (BehaviorSubject, Subject, Observable)
- **@progress/kendo-angular-layout** (DrawerItem)
- **@progress/kendo-angular-menu** (MenuItem)
- **@progress/kendo-angular-navigation** (BreadCrumbItem)
- **@progress/kendo-svg-icons** (SVGIcon)

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, docs/README.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests
