# @meshmakers/octo-services

Angular library providing services for interacting with OctoMesh backend APIs.

Part of the [@meshmakers](https://www.npmjs.com/org/meshmakers) package ecosystem.

## Features

- **HTTP Services** - REST API clients for Asset Repository, Identity Service, Bot Service, Communication Controller
- **GraphQL Services** - Construction Kit queries for types, attributes, and models
- **Job Management** - Background job execution with progress tracking
- **TUS Upload** - Resumable file uploads for large database restores
- **Error Handling** - Apollo Link for GraphQL error handling with user notifications
- **Notification subscriptions** - `System.Notification` subscription and recipient API, imported from the entry point
  `@meshmakers/octo-services/notifications` only (AB#9650; the former names on `@meshmakers/octo-services` were
  removed in AB#9654)

## Build & Test

```bash
# Build
npm run build:octo-services

# Lint
npm run lint:octo-services

# Run tests
npm run test:octo-services
```

## Architecture

```
octo-services/
├── src/
│   ├── public-api.ts
│   ├── lib/notifications/              # Notification subscription API (entry point ./notifications)
│   └── lib/
│       ├── services/
│       │   ├── health.service.ts            # Backend health checks
│       │   ├── asset-repo.service.ts        # Tenant and model management
│       │   ├── identity-service.ts          # User, role, client management
│       │   ├── bot-service.ts               # Background job execution
│       │   ├── job-management.service.ts    # Job progress tracking with UI
│       │   ├── communication.service.ts     # Adapter and pipeline management
│       │   ├── tus-upload.service.ts        # Resumable file uploads (TUS)
│       │   ├── ck-type-selector.service.ts  # Query CK types (GraphQL)
│       │   ├── ck-type-attribute.service.ts # Query CK type attributes (GraphQL)
│       │   ├── ck-model.service.ts          # Check model availability (GraphQL)
│       │   ├── attribute-selector.service.ts # Query columns (GraphQL)
│       │   ├── configuration.service.ts     # Configuration injection token
│       │   └── tenant-provider.ts           # Tenant ID injection token
│       ├── graphQL/                         # GraphQL queries and generated types
│       ├── shared/                          # DTOs, models, and utilities
│       ├── options/                         # Configuration options
│       └── compat/                          # Backward compatibility exports
```

## Services

### HTTP Services

| Service | Description |
|---------|-------------|
| `HealthService` | Backend health checks (Asset Repo, Identity, Bot, Communication, Mesh Adapter) |
| `AssetRepoService` | Tenant management, model import/export, user merging |
| `IdentityService` | User, role, and OAuth client management |
| `BotService` | Background job execution (fixup scripts, dump/restore) |
| `JobManagementService` | Job progress tracking with UI dialogs |
| `FileDownloadService` | Authenticated blob downloads (bearer via `authorizeInterceptor`, real file name) for any `BINARY_LINKED` value or URL |
| `FilesClientService` | File bytes API of the platform file system (AB#6178/AB#6230): upload by path or folder rtId with progress, replace content, download/preview by path or rtId, zip, folder statistics, capabilities, problem-details codes |
| `CommunicationService` | Adapter deployment, pipeline execution, and debugging |
| `TusUploadService` | Resumable file uploads via TUS protocol |

### GraphQL Services

| Service | Description |
|---------|-------------|
| `CkTypeSelectorService` | Query CK types with filtering, pagination, and derived types |
| `CkTypeAttributeService` | Query CK type and record attributes |
| `CkModelService` | Check model availability and versions |
| `AttributeSelectorService` | Query available query columns for a CK type |
| `CkMethodOperationService` | Read, list and follow operations of asynchronous CK methods (`runtime.operations`, AB#8448); `toOperationProgressView` maps them to `mm-operation-progress` |

## Quick Start

### 1. Implement Configuration Service

```typescript
import { Injectable } from '@angular/core';
import { IConfigurationService, AddInConfiguration } from '@meshmakers/octo-services';

@Injectable({ providedIn: 'root' })
export class AppConfigurationService implements IConfigurationService {
  private _config: AddInConfiguration = {} as AddInConfiguration;

  get config(): AddInConfiguration {
    return this._config;
  }

  async loadConfigAsync(): Promise<void> {
    this._config = await fetch('/assets/config.json').then(r => r.json());
  }
}
```

### 2. Register Providers

```typescript
import { CONFIGURATION_SERVICE } from '@meshmakers/octo-services';
import { AppConfigurationService } from './services/app-configuration.service';

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: CONFIGURATION_SERVICE, useClass: AppConfigurationService }
  ]
};
```

### 3. Use Services

```typescript
import { HealthService, CkTypeSelectorService } from '@meshmakers/octo-services';

@Component({ ... })
export class MyComponent {
  private readonly healthService = inject(HealthService);
  private readonly ckTypeSelector = inject(CkTypeSelectorService);

  async checkHealth(): Promise<void> {
    const health = await this.healthService.getAssetRepoServiceHealthAsync();
    console.log('Status:', health?.status);
  }

  loadTypes(): void {
    this.ckTypeSelector.getCkTypes({ searchText: 'Customer' })
      .subscribe(result => console.log('Types:', result.items));
  }
}
```

## Translation assets

The package ships `i18n/en.json` and `i18n/de.json` (namespace `MM.OCTO_SERVICES.*`, copied into the package by
`ng-package.json` → `assets`). Texts the services show or raise for users — upload and restore failures, the
job download and "job not found" toasts, the job progress text, the pipeline status errors, the adapter secret
rotation error, the notification recipient error — come from the optional token `OCTO_SERVICES_MESSAGES`
(`OctoServicesMessages`, every member optional; English defaults `DEFAULT_OCTO_SERVICES_MESSAGES` in
`src/lib/texts/octo-services-texts.ts`, mirrored in `en.json`; keys `OCTO_SERVICES_MESSAGE_KEYS`). octo-services
must not import `@meshmakers/shared-ui` at runtime (AB#9650), so it does not use `MM_TRANSLATE`. The services read
the token when a text is shown, so a host source with getters or a signal follows a language switch. A message
the server sends is passed as `{message}` and shown as sent inside the translated frame. A consumer without the
token keeps the English texts unchanged.

Host wiring: copy `node_modules/@meshmakers/octo-services/i18n` into the app's assets (Refinery Studio:
`/i18n/octo-services`), add the package to the app's translation loader (`LIB_TRANSLATION_PACKAGES`) and provide

```ts
{ provide: OCTO_SERVICES_MESSAGES, useFactory: () => {
    const translate = inject(TranslateService);
    return liveMessages(OCTO_SERVICES_MESSAGE_KEYS, (k) => translate.instant(k) as string);
} }
```

Spec: `src/lib/texts/octo-services-texts.spec.ts`.

Not translated on purpose (`i18n-raw-ok`): host misconfiguration errors ("… services URL is not configured"),
caller bugs, and the identity method-path errors that mirror the REST endpoint's server message.
`formatSecretStatus` formats the timestamp with the formatter the caller passes (host language); its default
formats in English, never in the browser's locale.

## Detailed Documentation

See [docs/README.md](docs/README.md) for complete API reference with all method signatures and usage examples.

See [CLAUDE.md](CLAUDE.md) for development guidelines, CK ID types, GraphQL utilities, and testing patterns.

## Dependencies

- **Angular 21** (core, common/http)
- **Apollo Angular** (peer dependency, `^14.0.0`)
- **@apollo/client** (peer dependency, `^4.1.0` — the oldest 4.x line that has every API used here, so hosts on apollo-angular 14.1 / @apollo/client 4.1 keep installing; imported at runtime: `InMemoryCache`, `ApolloLink`, the error link)
- **graphql** (peer dependency, `^16.0.0 || ^17.0.0` like apollo-angular / @apollo/client; only the `DocumentNode` type is imported, which the public API exposes)
- **tus-js-client** (resumable uploads)
- **@meshmakers/shared-auth** (AuthorizeService for TUS uploads)
- **@meshmakers/shared-services** (MessageService, PagedResultDto)
- **@meshmakers/shared-ui** (ProgressWindowService for job tracking)

## Documentation and Testing Standards

- **All developer documentation must be written in English**
- **Every code change must include updated documentation** — update README.md, CLAUDE.md, docs/README.md, or inline docs when adding, modifying, or removing features
- **Unit tests and integration tests must be executed** after every code change
- **Existing tests must be updated** when the behavior of tested code changes
- **New tests must be added** when new features, components, or services are implemented
- Never commit code with failing tests
