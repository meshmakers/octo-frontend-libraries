# octo-services Library Guidelines

## Overview

The `@meshmakers/octo-services` library provides Angular services for interacting with the Octo Mesh backend services. It includes HTTP-based services for REST APIs and GraphQL services for Construction Kit queries.

## Build Commands

```bash
# From frontend-libraries directory
npm run build:octo-services

# Run tests
npm run test:octo-services

# Run lint
npx ng lint @meshmakers/octo-services
```

## GraphQL Code Generation

After modifying any `.graphql` file, run the code generator:

```bash
npm run codegen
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
├── services/           # Angular services
├── shared/             # DTOs, models, and utilities
├── graphQL/            # Generated GraphQL types and services
└── options/            # Configuration options
```

---

## Configuration

### AddInConfiguration

The central configuration interface for all service URLs:

```typescript
export interface AddInConfiguration {
  communicationServices: string;  // Communication Controller API base URL
  assetServices: string;          // Asset Repository API base URL
  botServices: string;            // Bot Service API base URL
  meshAdapterUrl: string;         // Mesh Adapter API base URL
  aiServices: string;             // AI Adapter API base URL
  reportingServices: string;      // Reporting service API base URL (tenant feature enable/disable)
  mcpServices?: string;           // MCP service API base URL (optional; absent on older platform-services)
  platformServices?: string;      // Platform service base URL (optional; apps set it from their bootstrap platformUri)
  crateDbAdminUrl: string;        // CrateDB Admin URL
  issuer: string;                 // Identity Service / OAuth issuer URL
  grafanaUrl: string;             // Grafana dashboard URL
  systemTenantId: string;         // System tenant identifier
  clientId: string;               // OAuth client ID
  redirectUri: string;            // OAuth redirect URI
  postLogoutRedirectUri: string;  // OAuth post-logout redirect URI
}
```

### IConfigurationService

Applications must provide their own implementation of `IConfigurationService`:

```typescript
// In your app
@Injectable({ providedIn: 'root' })
export class AppConfigurationService implements IConfigurationService {
  private _config: AddInConfiguration = {} as AddInConfiguration;

  get config(): AddInConfiguration {
    return this._config;
  }

  async loadConfigAsync(): Promise<void> {
    // Load configuration from server/environment
    this._config = await fetch('/config.json').then(r => r.json());
  }
}

// In app.config.ts
providers: [
  { provide: CONFIGURATION_SERVICE, useClass: AppConfigurationService }
]
```

---

## HTTP-Based Services

### HealthService

Checks health status of backend services.

| Method | Returns | Description |
|--------|---------|-------------|
| `getAssetRepoServiceHealthAsync()` | `Promise<HealthCheck \| null>` | Asset Repository health |
| `getIdentityServiceAsync()` | `Promise<HealthCheck \| null>` | Identity Service health |
| `getBotServiceAsync()` | `Promise<HealthCheck \| null>` | Bot Service health |
| `getCommunicationControllerServiceAsync()` | `Promise<HealthCheck \| null>` | Communication Controller health |
| `getMeshAdapterAsync()` | `Promise<HealthCheck \| null>` | Mesh Adapter health |

`GET <service>/health` needs a Bearer token since AB#6739 (anonymous callers get `401`). The
`authorizeInterceptor` attaches it for every URL in `wellKnownServiceUris`, so a host must list the
service there (Studio lists asset, bot, communication, ai, reporting, identity and the mesh adapter).
A `503` returns the report body (an unhealthy service). A refused call (`401`/`403`), an unreachable
service or any other error yields `null` — shown as "unknown", never thrown.

### AssetRepoService

Manages tenants and model import/export. **Tenant-aware**: uses `TENANT_ID_PROVIDER` (injected as `optional: true`) to resolve the current tenant ID for tenant management API requests. Falls back to `'octosystem'` when the provider is not available or returns `null`. Tenant API URLs follow the pattern `{assetServices}{tenantId}/v1/tenants`.

**Tenant Management (child tenants of the current tenant):**

| Method | Description |
|--------|-------------|
| `getTenants(skip, take)` | List child tenants with pagination |
| `getOwnTenant()` | Get the tenant the caller is signed into, including its `database` — `GET {assetServices}{tenantId}/v1/tenants/self` (AB#4601). The tenants list holds only children and a tenant's registry entry lives in its parent's database, so the current tenant's database name is not derivable client-side; needed to restore the current tenant from a backup. |
| `getTenantDetails(childTenantId)` | Get child tenant details |
| `createTenant(tenantDto)` | Create a new child tenant |
| `attachTenant(tenantDto)` | Attach existing database as child tenant |
| `detachTenant(childTenantId)` | Detach child tenant (keep database) |
| `deleteTenant(childTenantId)` | Delete child tenant and database |

**Model Import/Export:**

| Method | Description |
|--------|-------------|
| `importRtModel(tenantId, file)` | Import runtime model from file |
| `importCkModel(tenantId, file)` | Import construction kit model |
| `exportRtModelByQuery(tenantId, queryId)` | Export RT model by query |
| `exportRtModelDeepGraph(tenantId, rtIds, ckTypeId, followSpecs?)` | Export deep graph. Optional `followSpecs: DeepGraphFollowSpecDto[]` (`{roleId, direction}`, direction `DeepGraphDirectionDto.Inbound=1`/`Outbound=2`) switches from the default ParentChild descent to directed role-set traversal (AB#5003) — how identity exchange drags a permission's policies/grants, a role's permissions, a group's roles/child-groups. Omitted/empty ⇒ historical body/behaviour. Direction travels as the backend GraphDirections integer. |

**Tenant Feature Toggle — Stream Data (AB#4215) + aggregate status (AB#4884):**

| Method | Description |
|--------|-------------|
| `enableStreamData(tenantId)` | Enable Stream Data feature (flag on + `System.StreamData` model import; no storage until an archive is activated) — `POST {assetServices}{tenantId}/v1/streamdata/enable` |
| `disableStreamData(tenantId)` | Disable Stream Data feature (reversible flag flip; refused with 409 while archives are still activated, model and data are kept; precondition for tenant delete/detach, AB#4255) — `POST {assetServices}{tenantId}/v1/streamdata/disable` |
| `getTenantFeaturesStatus(tenantId)` | `TenantFeaturesStatus { streamData { instanceEnabled, tenantEnabled }, communication, reporting, aiServices }` — the enabled flags the tenant delete/detach guard evaluates (AB#4884; CK model presence would lie after a disable). Whether a service is installed at all comes from `_configuration` (empty URL = not installed). `null` when unconfigured — `GET {assetServices}{tenantId}/v1/features/status`. Replaces the former `streamdata/status`. |

### IdentityService

Manages users, roles, and OAuth clients. **Tenant-aware**: uses `TENANT_ID_PROVIDER` (injected as `optional: true`) to resolve the current tenant ID for API requests. Falls back to `'octosystem'` when the provider is not available or returns `null`. API URLs follow the pattern `{issuer}{tenantId}/v1/...`.

**User Management:**

| Method | Description |
|--------|-------------|
| `getUsers(skip, take)` | List users with pagination |
| `getUserDetails(userName)` | Get user details |
| `createUser(userDto)` | Create user — CK method `User.CreateUser`, REST fallback (see below) |
| `updateUser(userName, userDto)` | Update user |
| `deleteUser(userName)` | Delete user |
| `resetPassword(userName, password)` | Reset user password — CK method `User.ResetPassword`, REST fallback (see below) |
| `getUserRoles(userName)` | Get user's roles (direct + group-inherited) |
| `getUserDirectRoles(userName)` | Get user's directly assigned roles only |
| `updateUserRoles(userName, roles, userRtId?)` | Replace the user's direct roles — CK method `User.SetRoles`, REST fallback (see below) |
| `addUserToRole(userName, roleName, userRtId?)` | Add user to role — CK method `User.AddRole`, REST fallback |
| `removeRoleFromUser(userName, roleName, userRtId?)` | Remove user from role — CK method `User.RemoveRole`, REST fallback |

**Identity user methods and REST fallback** (Feature F5.6 AB#5704; AB#8864 for create and reset, AB#8863 for the
roles and the merge):

| Library method | CK method (GraphQL) | REST endpoint it replaces | Falls back to REST on |
|----------------|---------------------|---------------------------|------------------------|
| `createUser(userDto)` | `System.Identity/User.CreateUser-1` — `runtime.systemIdentityUsers.createUser(input:)` (`graphQL/identityUserCreateUser.graphql`) | `POST {tenant}/v1/users` | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |
| `resetPassword(userName, password)` | `System.Identity/User.ResetPassword-1` — `runtime.systemIdentityUsers.resetPassword(rtId:, input:)` (`graphQL/identityUserResetPassword.graphql`) | `POST {tenant}/v1/users/ResetPassword` | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |
| `updateUserRoles(userName, roles, userRtId?)` | `System.Identity/User.SetRoles-1` — `setRoles(rtId:, input: { roleNames })` (`graphQL/identityUserSetRoles.graphql`) | `PUT {tenant}/v1/users/{userName}/roles` (role ids) | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |
| `addUserToRole(userName, roleName, userRtId?)` | `System.Identity/User.AddRole-1` — `addRole(rtId:, input: { roleName })` (`graphQL/identityUserAddRole.graphql`) | `PUT {tenant}/v1/users/{userName}/roles/{roleName}` | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |
| `removeRoleFromUser(userName, roleName, userRtId?)` | `System.Identity/User.RemoveRole-1` — `removeRole(rtId:, input: { roleName })` (`graphQL/identityUserRemoveRole.graphql`) | `DELETE {tenant}/v1/users/{userName}/roles/{roleName}` | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |
| `mergeUsers(targetUserName, sourceUserName, targetUserRtId?)` | `System.Identity/User.Merge-1` — `merge(rtId:, input: { sourceUserName })` on the target (`graphQL/identityUserMerge.graphql`) | `POST {tenant}/v1/users/{userName}/merge` | schema mismatch, `METHOD_HANDLER_NOT_AVAILABLE` |

- **Rule** (`IdentityService.runUserMethod`): the mutation runs with `OCTO_SILENT_ERRORS` (no toast) and
  `fetchPolicy: 'no-cache'` (the Apollo cache never holds the password) and `errorPolicy: 'none'` (pinned, so a host
  default of `all` or `ignore` cannot turn a refusal into a success or skip the REST fallback). A **schema mismatch** (every GraphQL error is
  `FIELDS_ON_CORRECT_TYPE`, `KNOWN_TYPE_NAMES`, `KNOWN_ARGUMENT_NAMES` or "Cannot query field" / "Unknown type|argument",
  also inside the body of a 400 `ServerError` — `isGraphQlSchemaMismatch`) and **`METHOD_HANDLER_NOT_AVAILABLE`**
  (`isMethodHandlerNotAvailable`; the password methods are off until `Methods:Identity:EnablePasswordMethods=true`) both
  mean the method did not run: the same request is completed through REST, and the operation uses REST for that tenant
  (`TENANT_ID_PROVIDER`) for the rest of the session, logged once with `console.info` (tenant and reason, no value).
  Every other method error is raised as `IdentityMethodError` and never retried through REST.
- A host **without Apollo** (`inject(Apollo, { optional: true })` is `null`) or without a default Apollo client uses
  REST. The method goes to the tenant of the default client, the fallback to the tenant of `TENANT_ID_PROVIDER`; hosts
  keep both on the same tenant (the Refinery Studio does). Concurrent calls that fall back log once. `createUser` with
  `resetPasswordOnLogin: true` uses REST, because the method has no such parameter.
- `resetPassword` needs the user's rtId: it reads `GET users/{userName}` once (404 → `IdentityMethodError`
  `METHOD_TARGET_NOT_FOUND`, `User '<name>' not found.`, no toast).
- **Roles and merge** (AB#8863, `IdentityService.runUserTargetMethod`, which `resetPassword` uses too): the methods take the user's **rtId** and **role
  names**, the REST routes the user name and (for `updateUserRoles`) role ids. Role names come from the passed data
  (`RoleDto.name`); the rtId is the optional trailing parameter (`UserDto.userId`, the signatures stay source-compatible)
  or, without it, read once with `GET users/{userName}` (404 → `METHOD_TARGET_NOT_FOUND`). Pass it when you have it: no
  extra round trip. The fallback is remembered per tenant **and operation**. The REST fallback URLs encode the user and
  role names (`encodeURIComponent`). Method refusals keep their code
  (`ROLE_NOT_FOUND`, `ROLE_ALREADY_ASSIGNED`, `ROLE_NOT_ASSIGNED`, `SOURCE_USER_NOT_FOUND`, `CANNOT_MERGE_INTO_ITSELF`,
  `MERGE_FAILED`, `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN` with `parameters.reason` of the role change guard,
  `METHOD_VALIDATION_FAILED`, ...); for the role and merge codes and `METHOD_TARGET_NOT_FOUND` the text equals the REST
  text of the replaced endpoint (`Role with name 'x' not found.`, `User 'u' already has role 'r'`, `User 'u' doesn't have
  role 'r'`, `Source user 'x' not found.`, `Cannot merge a user into itself.`, `User with name 'u' not found.` /
  `Target user 'u' not found.`); others keep the gateway's message. `identityUserFailureOf` maps only the REST answers of
  create and reset to codes; REST refusals of the role and merge endpoints stay `HttpErrorResponse` and are toasted by
  `MmHttpErrorInterceptor` as before.
- **Differences between the paths (roles)**: REST `addUserToRole` also refuses a role the user holds only through a
  group, the method adds it as a direct role; REST `removeRoleFromUser` accepts a group-only role and changes nothing, the
  method answers `ROLE_NOT_ASSIGNED`.
- **E-mail**: the REST reset sends the user the password-reset e-mail; the method sends none yet (AB#7775).
- **Errors**: `identityUserFailureOf(error, userName?)` (`shared/identity-method-error.ts`) gives `{ code, message,
  parameters, details }` for an `IdentityMethodError` and for the REST `HttpErrorResponse` alike — same code and same
  text for `PASSWORD_POLICY_VIOLATION` (one `details` entry per failed rule; texts = `PASSWORD_RULE_DESCRIPTIONS`, the
  identity service's REST texts with the default password options, AB#8523), `USER_ALREADY_EXISTS` (`parameters.field`
  = `userName` | `email`, title of the REST 409) and `METHOD_TARGET_NOT_FOUND`. Other codes keep the gateway's
  language-neutral message. `null` = no refusal (network, 5xx): report it as before. REST refusals stay
  `HttpErrorResponse`, so `MmHttpErrorInterceptor` toasts them as before.
- **Schema source**: the `createUser` / `resetPassword` fields and their four input/result types were added to
  `schema.graphql` surgically (2026-11-15) from an introspection of a local scratch tenant (System.Identity 3.x, identity
  services 3.5.x, asset repository `main`). The `setRoles` / `addRole` / `removeRole` / `merge` fields and their eight
  input/result types (AB#8863, 2026-11-15) follow the same generated shape, written from the System.Identity 3.2.x model
  (`ck-user.yaml` of `octo-identity-services` `main`, methods `SetRoles-1`, `AddRole-1`, `RemoveRole-1`, `Merge-1`) and the
  asset repository's method type builder (`CkMethodGraphTypes`: `<Type><Method>MethodInput` / `…MethodResult`,
  `StringArray` → `[String!]!`). Confirmed against the local stack on 2026-11-16 (scratch tenant, asset repository and
  identity services `main`): the four fields and their input types exist as written, success answers carry
  `invocationId`, refusals arrive as HTTP 200 with `data.…<field> = null` and one error (`extensions.code`, `codes`,
  `details` as a **string**, `parameters`: `roleName` for `ROLE_NOT_FOUND`, `methodId` for `METHOD_TARGET_NOT_FOUND`,
  empty for the other role and merge codes). `details` is an array only for `PASSWORD_POLICY_VIOLATION` (see Errors
  below); `methodFailureOf` ignores a string. The recorded shapes are pinned in `identity-service.role-merge-methods.spec.ts`
  ("error answers recorded on the local stack"). On that stack `createUser` answered `METHOD_HANDLER_NOT_AVAILABLE`
  (`reason = no-live-handler`, password methods off), which is the REST fallback case.
- **Removing the fallback later** (own story once Gerald sets the REST sunset date): drop the `rest` branch of
  `createUser` / `resetPassword` / `updateUserRoles` / `addUserToRole` / `removeRoleFromUser` / `mergeUsers`,
  `runUserMethod`'s fallback set and `resetPasswordOnLogin` REST path, and make Apollo required for these methods.
- Specs: `identity-service.user-methods.spec.ts` (create, reset) and `identity-service.role-merge-methods.spec.ts`
  (roles, merge) — real Apollo client with an `InMemoryCache` on a scripted link.

**Identity admin methods and REST fallback** (AB#10949, F6.1 AB#5706): the identity admin writes below run their
`System.Identity` CK method through GraphQL first and use the REST route only as a fallback; the routes are deprecated
and go away with F6.2 (AB#5707).

| Library method | CK method (GraphQL mutation) | REST route it replaces |
|----------------|------------------------------|------------------------|
| `createGroup(dto, context?)` | `Group.CreateGroup-1` (static; role ids resolved to names; the new group read with `GET groups/{rtId}`) | `POST groups` |
| `updateGroup(rtId, dto, context?)` | `Group.UpdateGroup-1` (the group read with `GET groups/{rtId}`) | `PUT groups/{rtId}` |
| `deleteGroup(rtId)` | `Group.DeleteGroup-1` | `DELETE groups/{rtId}` |
| `updateGroupRoles(rtId, roleIds, context?)` | `Group.SetRoles-1` (role ids resolved to names) | `PUT groups/{rtId}/roles` |
| `addUserToGroup` / `removeUserFromGroup` | `Group.AddMember-1` / `RemoveMember-1` (`memberKind` `USER`, user rtId) | `PUT/DELETE groups/{rtId}/members/users/{userId}` |
| `addClientToGroup` / `removeClientFromGroup` | `Group.AddMember-1` / `RemoveMember-1` (`memberKind` `CLIENT`, client id) | `PUT/DELETE groups/{rtId}/members/clients/{clientId}` |
| `addGroupToGroup` / `removeGroupFromGroup` | `Group.AddChildGroup-1` / `RemoveChildGroup-1` | `PUT/DELETE groups/{rtId}/members/groups/{childGroupId}` |
| `provisionCurrentUser(targetTenantId)` | `ExternalTenantUserMapping.ProvisionCurrentUser-1` (static, in the caller's tenant) | `POST adminProvisioning/{targetTenantId}/provisionCurrentUser` |
| `createAdminProvisioning(targetTenantId, dto)` | `ExternalTenantUserMapping.ProvisionAdmin-1` | `POST adminProvisioning/{targetTenantId}` |
| `createAdminProvisioningWithGroups(targetTenantId, dto)` | `ExternalTenantUserMapping.ProvisionAdminWithGroups-1` | `POST adminProvisioning/{targetTenantId}/withGroups` |
| `deleteAdminProvisioning(targetTenantId, mappingRtId)` | `ExternalTenantUserMapping.RemoveAdminProvisioning-1` | `DELETE adminProvisioning/{targetTenantId}/{mappingRtId}` |
| `createExternalTenantUserMapping(dto)` | `ExternalTenantUserMapping.CreateMapping-1` | `POST externalTenantUserMappings` |
| `deleteExternalTenantUserMapping(rtId)` | `ExternalTenantUserMapping.DeleteMapping-1` | `DELETE externalTenantUserMappings/{rtId}` |
| `createRole(roleDto)` | `Role.CreateRole-1` (static) | `POST roles` |
| `updateRole(roleName, roleDto)` | `Role.UpdateRole-1` (rtId read once with `GET roles/names/{roleName}`) | `PUT roles/{roleName}` |
| `deleteRole(roleName)` | `Role.DeleteRole-1` (rtId read once with `GET roles/names/{roleName}`) | `DELETE roles/{roleName}` |
| `createClient(dto)` | `Client.CreateClient-1` (static; fields as the REST facade maps them, an empty secret is omitted) | `POST clients` |
| `updateClient(clientId, dto)` | `Client.UpdateClient-1` (client rtId read with `GET clients/{clientId}`; no `allowedScopes` resets them, as on REST) | `PUT clients/{clientId}` |
| `deleteClient(clientId)` | `Client.DeleteClient-1` | `DELETE clients/{clientId}` |
| `updateClientRoles(clientId, roleIds)` | `Client.SetRoles-1` (role ids resolved to names) | `PUT clients/{clientId}/roles` |
| `addClientToRole` / `removeRoleFromClient` | `Client.AddRole-1` / `RemoveRole-1` (an unknown role on remove is a success, as on REST) | `PUT/DELETE clients/{clientId}/roles/{roleName}` |
| `provisionClientInExistingTenants(clientId)` | `Client.ProvisionMirrors-1` (result in the REST shape) | `POST clients/{clientId}/mirrors/provisionInExistingTenants` |
| `provisionClientInTenant(clientId, childTenantId)` | `Client.ProvisionMirrorInTenant-1` | `POST clients/{clientId}/mirrors/provisionInTenant` |
| `unprovisionClientFromTenant(clientId, childTenantId)` | `Client.RemoveMirror-1` | `DELETE clients/{clientId}/mirrors/{childTenantId}` |
| `setClientAutoProvisionInChildTenants(clientId, enabled)` | `Client.SetMirrorAutoProvision-1` | `PATCH clients/{clientId}/autoProvisionInChildTenants` |
| `cleanOverlayEntries(overlayName?, tenantId?)` | `Client.CleanOverlayEntries-1` (static; current tenant only, another `tenantId` keeps REST) | `DELETE clients/cleanOverlayEntries` |
| `createIdentityProvider(dto)` | `<Type>IdentityProvider.CreateIdentityProvider-1` (static, on the type of `dto.$type`; the stored provider read with `GET identityproviders/{rtId}`) | `POST identityproviders` |
| `updateIdentityProvider(rtId, dto)` | `<Type>IdentityProvider.UpdateIdentityProvider-1` (an empty secret keeps the stored one) | `PUT identityproviders/{rtId}` |
| `deleteIdentityProvider(rtId)` | `<Type>IdentityProvider.DeleteIdentityProvider-1` (type read with `GET identityproviders/{rtId}`) | `DELETE identityproviders/{rtId}` |
| `createEmailDomainGroupRule(dto)` | `EmailDomainGroupRule.CreateEmailDomainGroupRule-1` (static; the stored rule read with `GET emaildomaingrouprules/{rtId}`) | `POST emaildomaingrouprules` |
| `updateEmailDomainGroupRule` / `deleteEmailDomainGroupRule` | `EmailDomainGroupRule.UpdateEmailDomainGroupRule-1` / `DeleteEmailDomainGroupRule-1` | `PUT/DELETE emaildomaingrouprules/{rtId}` |
| `createDataPermission(dto)` | `DataPermission.CreateDataPermission-1` (static) | `POST dataPermissions` |
| `deleteDataPermission(permissionId)` | `DataPermission.DeleteDataPermission-1` (rtId read by permission id, `identityDataPermissionByPermissionId`) | `DELETE dataPermissions/{permissionId}` |
| `createDataPolicy(permissionId, policy)` | `DataPermission.CreatePolicy-1` (returns the policy rtId) | `POST dataPermissions/{permissionId}/policies` |
| `grantDataPermissionToRole` / `revokeDataPermissionFromRole` | `DataPermission.GrantToRole-1` / `RevokeFromRole-1` (already granted / not granted is a success, as on REST) | `POST/DELETE dataPermissions/{permissionId}/roles/{roleName}` |
| `deleteDataPolicy(policyRtId)` | `DataPolicy.DeleteDataPolicy-1` | `DELETE dataPermissions/policies/{policyRtId}` |
| `setDataPolicyEnforcementMode(policyRtId, mode)` | `DataPolicy.SetEnforcementMode-1` | `PUT dataPermissions/policies/{policyRtId}/enforcementMode` |

- **Rule** (`IdentityService.runAdminMethod`, shared `CkMethodFallback` of `shared/ck-method-fallback.ts`, the same rule
  as the communication writes): a schema without the method or `METHOD_HANDLER_NOT_AVAILABLE` completes the request
  through REST and keeps that operation on REST for the tenant for the session (one `console.info` without request
  values, no toast); every other method error rejects with `IdentityMethodError` and is never retried through REST.
  Mutations run silently (`OCTO_SILENT_ERRORS`), without cache and with `errorPolicy: 'none'`. A host without Apollo uses
  REST; the method goes to the current tenant of `TENANT_ID_PROVIDER`.
- **Errors**: `IdentityMethodError` now extends `CkMethodError` (`code`, `parameters`, `message`), so
  `ckMethodOrRestErrorMessageOf(error)` reads every method error and the REST `HttpErrorResponse` alike, and
  `identityUserFailureOf` keeps working for pages that branch on `METHOD_FORBIDDEN` / `parameters.reason`
  (`self-grant`, `role-not-held`, `last-administrator`). Texts are worded like the replaced REST endpoint where it had
  one (`A group with name 'x' already exists.`, `Role with id 'x' not found.`, `A group cannot be a member of itself.`,
  `Adding this group would create a circular reference.`, `User 'x' not found.`, `Client 'x' not found. ...`,
  `Child group not found.`, `Role name 'x' is already taken.`, `Role 'x' not found.`). A `METHOD_FORBIDDEN` without a
  text of its own reads `methodForbiddenMessage(parameters)`: the role change guard's sentence for its `reason` (the REST
  problem title: `self-grant`, `role-not-held` with the role names, `last-administrator`, `built-in-role`), else
  `You are not allowed to make this change.`, followed by `(METHOD_FORBIDDEN: <reason>)` — never the gateway's bare
  `The CK method call failed: METHOD_FORBIDDEN` (also for the user methods, `methodFailureOf`). Other codes keep the
  gateway's message. Helper: `identityMethodErrorOf(error, messages)`.
- **Role ids**: the REST routes name roles by id, the methods by name. `createGroup` and `updateGroupRoles` read the
  names once with `identityRoleNamesByIds` (`systemIdentityRole(rtIds:)`); an id that names no readable role is
  `ROLE_NOT_FOUND` (`Role with id 'x' not found.`) and nothing is written.
- **Admin provisioning and cross-tenant grants**: the mapping methods return `AdminProvisioningResult`, mapped to the
  REST shape `ExternalTenantUserMappingDto` (`mappingRtId` → `id`). Admin provisioning refusals carry the texts of
  `AdminProvisioningController` (`Tenant 'x' not found.`, `Tenant 'x' is still initializing. Please try again shortly.`,
  `A mapping for this source user already exists` with `parameters.existingMappingId`, `Mapping 'm' not found in tenant
  't'.`). The cross-tenant grant writes reject on **both** paths with the same `CrossTenantGrantError`:
  `SOURCE_TENANT_NOT_PERMITTED` → `SourceTenantNotPermitted` (403), `UNKNOWN_GROUP` → `UnknownGroup` (400,
  `unknownGroupIds`), `MAPPING_ALREADY_EXISTS` → `ExternalTenantUserMappingAlreadyExists` (409, `existingMappingId`),
  `METHOD_FORBIDDEN` with `reason` `self-grant` / `role-not-held` / `last-administrator` → `RoleChangeRefused` (403/409,
  `roleNames`), any other `METHOD_FORBIDDEN` → `Forbidden`; other refusals stay `IdentityMethodError`.
- **Same outcome as REST**: a member or child group added twice, a non-member removed, an unknown user removed (and a
  client rtId that names nothing removed) stay a success, as the REST routes answered `200` without a change (the
  octo-cli does the same). The optional `context` (AB#10518) applies to the REST path only; method calls never toast.
- **Clients, providers, rules and data permissions** (second wave): the client writes read the client rtId once with
  `GET clients/{clientId}` (unknown client: `METHOD_TARGET_NOT_FOUND` with the REST text, nothing written); the data
  permission writes read the permission rtId through GraphQL by permission id. `CreateClient`, `UpdateClient`,
  `CreateIdentityProvider` and `UpdateIdentityProvider` are offered through GraphQL only with the identity switch for
  secret-carrying methods (`Methods:Identity:EnablePasswordMethods`); without it the gateway answers
  `METHOD_HANDLER_NOT_AVAILABLE` and the call uses REST. The provider methods are called on the concrete provider type
  (`IdentityProviderDto.$type`, the mutation is built per type by `identityProviderMethodDocument`, not generated, to keep 21 near-identical documents out of the Studio bundle); a DTO without a known type uses REST. An invalid policy scope or
  enforcement mode is refused before anything is sent, with the REST text. A write for another tenant than the current
  one (`cleanOverlayEntries(…, childTenantId)` of the child-tenant backup) keeps the REST call unchanged: no method is
  called in a child tenant with the parent's token until AB#10955 decides how a parent administrator does that.
  Texts worded like the REST endpoints: `Client with id 'x' already exists.` / `does not exist.` / `not found.`,
  `Client 'x' is not flagged AutoProvisionInChildTenants. Set the flag first.`, `No mirror tracked for client 'x' in child
  tenant 'c'.`, `Name must be unique`, the provider name rule, `EmailDomainPattern must be unique`, `Data permission 'x'
  already exists.` / `not found.`, `Data policy 'x' not found.`, `Role 'x' not found.`.
- Spec: `identity-service.admin-methods.spec.ts` (real Apollo client on a scripted link, one block per area).
  Second wave (clients, providers, rules, data permissions): `identity-service.admin-methods-wave2.spec.ts`.

**Role Management:**

| Method | Description |
|--------|-------------|
| `getRoles(skip, take)` | List roles with pagination |
| `getRoleDetails(roleName)` | Get role details |
| `createRole(roleDto)` | Create role |
| `updateRole(roleName, roleDto)` | Update role |
| `deleteRole(roleName)` | Delete role |

**Client Management:**

| Method | Description |
|--------|-------------|
| `getClients(skip, take)` | List OAuth clients |
| `getClientDetails(clientId)` | Get client details |
| `createClient(clientDto)` | Create client |
| `updateClient(clientId, clientDto)` | Update client |
| `deleteClient(clientId)` | Delete client |
| `getClientRoles(clientId)` | Get a client's directly-assigned role IDs (AB#4183) |
| `updateClientRoles(clientId, roleIds)` | Replace a client's directly-assigned roles (AB#4183) |
| `addClientToRole(clientId, roleName)` | Assign a single role (by name) to a client (AB#4183) |
| `removeRoleFromClient(clientId, roleName)` | Remove a single role (by name) from a client (AB#4183) |
| `addClientToGroup(rtId, clientId)` | Add a client (by RtId) as a group member (AB#4183) |
| `removeClientFromGroup(rtId, clientId)` | Remove a client (by RtId) from a group (AB#4183) |
| `cleanOverlayEntries(overlayName?, tenantId?)` | Strip `overlay:*` URIs (or a specific `overlay:<name>`) from every blueprint-managed client, preserving `base`/`api` URIs (AB#4209 deliverable 7). `tenantId` targets a specific tenant (e.g. a child tenant being backed up) instead of the ambient route tenant. `DELETE {issuer}{tenantId}/v1/clients/cleanOverlayEntries` |

**Identity Provider Management:**

| Method | Description |
|--------|-------------|
| `getIdentityProviders()` | List all identity providers |
| `getIdentityProviderDetails(rtId)` | Get identity provider details |
| `createIdentityProvider(dto)` | Create identity provider |
| `updateIdentityProvider(rtId, dto)` | Update identity provider |
| `deleteIdentityProvider(rtId)` | Delete identity provider |

**Email Domain Group Rules:**

| Method | Description |
|--------|-------------|
| `getEmailDomainGroupRules()` | List all email domain group rules |
| `getEmailDomainGroupRuleDetails(rtId)` | Get email domain group rule details |
| `createEmailDomainGroupRule(dto)` | Create email domain group rule |
| `updateEmailDomainGroupRule(rtId, dto)` | Update email domain group rule |
| `deleteEmailDomainGroupRule(rtId)` | Delete email domain group rule |

**Group Management:**

| Method | Description |
|--------|-------------|
| `getGroups()` | List all groups |
| `getGroupsPaged(skip, take)` | List groups with pagination |
| `getGroupById(rtId)` | Get group by ID |
| `getGroupByName(groupName)` | Get group by name |
| `createGroup(dto, context?)` | Create group |
| `updateGroup(rtId, dto, context?)` | Update group name/description |
| `deleteGroup(rtId)` | Delete group |
| `getGroupRoles(rtId)` | Get assigned role IDs |
| `updateGroupRoles(rtId, roleIds, context?)` | Replace role assignments |
| `addUserToGroup(rtId, userId, context?)` | Add user member |
| `removeUserFromGroup(rtId, userId, context?)` | Remove user member |
| `addGroupToGroup(rtId, childGroupId, context?)` | Add nested group member |
| `removeGroupFromGroup(rtId, childGroupId, context?)` | Remove nested group member |

The optional `context` (an `HttpContext`) reaches the request unchanged. A caller that explains a refusal itself
passes `new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [403])`, so the global error interceptor shows no toast
next to its own message (the Studio group and user forms do this for the self-grant refusal, AB#10518).

**Utilities:**

| Method | Description |
|--------|-------------|
| `generatePassword()` | Generate secure password |
| `mergeUsers(targetUserName, sourceUserName, targetUserRtId?)` | Merge source user into target user — CK method `User.Merge`, REST fallback (see above) |
| `userDiagnostics()` | Get user diagnostics info |

**Cross-Tenant Admin Provisioning** (routed via the caller's current tenant, `{issuer}{currentTenant}/v1/adminProvisioning/{targetTenantId}/...`, tenant from `TENANT_ID_PROVIDER` with the usual `octosystem` fallback; never hard-code the system tenant here: the tenant gate refuses a user token on a route tenant it was not issued for. The backend allows the caller's own tenant and its descendants as targets, every tenant for a system-tenant caller):

| Method | Description |
|--------|-------------|
| `getAdminProvisionedUsers(targetTenantId)` | List existing cross-tenant user mappings in the target tenant |
| `provisionCurrentUser(targetTenantId)` | Provision the caller into the target tenant with all roles |
| `createAdminProvisioning(targetTenantId, dto)` | Create a mapping for an arbitrary parent-tenant user with chosen roles |
| `deleteAdminProvisioning(targetTenantId, mappingRtId)` | Remove a mapping |
| `getProvisioningSourceUsers(targetTenantId, search?, take=20)` | Search provisionable users from the target's ancestor tenants (powers the user picker) |
| `getProvisioningRoles(targetTenantId)` | List the target tenant's roles (assignable options for a mapping) |
| `getProvisioningGroups(targetTenantId)` | List the target tenant's groups (assignable options for a mapping) |
| `createAdminProvisioningWithGroups(targetTenantId, dto)` | Create a mapping and make it a member of the given target-tenant groups (group-based grant used by the Studio Add User dialog) |

**Cross-tenant grants in the current tenant** (AB#8427, Feature AB#8314 — REST base `{issuer}{currentTenant}/v1/externalTenantUserMappings`, tenant from `TENANT_ID_PROVIDER` like the data-permission methods; contract `octo-identity-services/docs/CONCEPT-SIBLING-TENANT-GRANTS.md`). Use these on the target tenant's own pages; the `adminProvisioning` methods above stay for the parent's view and are unchanged. DTOs in `shared/externalTenantUserMappingDto.ts`, typed error in `shared/crossTenantGrantError.ts`.

| Method | Route | Answers |
|--------|-------|---------|
| `lookupSourceUser({sourceTenantId, identifier})` | `POST .../sourceUserLookup` (AB#8341) | `SourceUserLookupResultDto` (no e-mail); `null` for `404 SourceUserNotFound` (every negative case); throws `NotAvailable` for a `404` **without** `code` (identity service without AB#8341 — never `null`), `SourceUserLookupRateLimited` with `retryAfterSeconds` read from the body (the browser cannot read `Retry-After` cross-origin) |
| `createExternalTenantUserMapping(dto)` | `POST ...` | the mapping (`groupNames` filled); `groupIds` (groups of the current tenant, AB#8343) is sent only when set — `null`/`undefined` is left out of the body. Throws `SourceTenantNotPermitted`, `UnknownGroup` (`unknownGroupIds`), `ExternalTenantUserMappingAlreadyExists` (`existingMappingId`), `RoleChangeRefused` |
| `getExternalTenantUserMappings({skip?, take?, sourceTenantId?})` | `GET ...` | granted cross-tenant users: source tenant, user, `roleIds`, `groupNames` |
| `deleteExternalTenantUserMapping(rtId)` | `DELETE .../{rtId}` | removes the grant; throws `RoleChangeRefused` for `409 last-administrator` |

`CrossTenantGrantError` (`kind`, `status`, `problemCode`, `title`, `retryAfterSeconds`, `unknownGroupIds`, `existingMappingId`, `roleNames`) is thrown for the documented answers; `kind` is one of `NotAvailable`, `SourceUserLookupRateLimited`, `SourceTenantNotPermitted`, `UnknownGroup`, `ExternalTenantUserMappingAlreadyExists`, `RoleChangeRefused` (role change guard: `403 self-grant`/`role-not-held`, `409 last-administrator`; show `title` unchanged) and `Forbidden` (any other `403`; `title` or the `message` of the older 403 body). Every other answer (401, validation 400, 5xx, 404 of an unknown mapping id) is rethrown as the original `HttpErrorResponse`. Every `403` of these routes is typed and marked caller-handled (`MM_CALLER_HANDLED_STATUSES = [403]`), so `MmHttpErrorInterceptor` shows no toast for it — the page shows its own message per `kind` (for `RoleChangeRefused`/`Forbidden` the `title`). The problem-shaped 400/404/409/429 answers are not toasted by the interceptor anyway. An untyped error keeps the interceptor's default reporting; show a generic message only when `MmHttpErrorInterceptor.reportsToUser(error)` is `false`. HTTP errors are recognised structurally (`isHttpErrorLike`, no `instanceof`), like the interceptor does. Branch on `kind`, never on the text. Problem codes as constants: `CrossTenantGrantProblemCodes`.

Personal data: the lookup identifier (user name or e-mail) goes only into the POST body. The service never logs it and `CrossTenantGrantError` carries no request data (pinned in `identity-service.cross-tenant-grants.spec.ts`); callers must not log the request either.

Backend availability: the lookup route is on identity `main` since AB#8341 (sibling sources answer `404` until the allow-list AB#8345 ships — only registry ancestors are found); `groupIds` is honoured once AB#8343 ships (until then an identity service stores the mapping without groups); `UnknownGroup` and `SourceTenantNotPermitted` come with AB#8343/AB#8345. The allow-list of the source tenant has its own client below (AB#8430).

**Allow-list of the current tenant as a source** (AB#8430 — REST `{issuer}{currentTenant}/v1/crossTenantGrantPermissions`, AB#8345, contract §6; DTO and error in `shared/crossTenantGrantPermissionsDto.ts`). Only administrators of the tenant (`UserManagement` and `TenantManagement`, token for this tenant) may call it.

| Method | Route | Answers |
|--------|-------|---------|
| `getCrossTenantGrantPermissions()` | `GET` | `{ targetTenantIds, etag }` — empty = nobody (default); `etag` = the `ETag` header or `null` |
| `setCrossTenantGrantPermissions(targetTenantIds, ifMatch?)` | `PUT` | replaces the whole list, returns the stored (normalised) list with its new `etag`; `ifMatch` is sent as `If-Match` unchanged |

Concurrency (AB#8520, server AB#8432, contract §6.1): keep the `etag` of the loaded list and pass it as `ifMatch`; never parse or rebuild the tag. Without `ifMatch` the server replaces unconditionally unless `Identity:CrossTenantGrantPermissions:RequireIfMatch` is on (then `428`).

Errors: `CrossTenantGrantPermissionsError` with `kind` `Forbidden` (403 → show "no permission"), `Invalid` (400, `validationErrors`), `NotAvailable` (404, identity without AB#8345), `Conflict` (412 — list changed since it was read, nothing written; `currentEtag` = the server's current tag or `null`; reload and apply the change again), `PreconditionRequired` (428 — `If-Match` required but not sent). Those statuses are caller-handled (`MM_CALLER_HANDLED_STATUSES`); others are rethrown unchanged.

**Data Permission Management** (AB#4977, epic AB#4969 — DTOs in `shared/dataPermissionDto.ts`, REST base `{issuer}{tenantId}/v1/dataPermissions`):

| Method | Description |
|--------|-------------|
| `getDataPermissions()` | List all data permissions incl. their policies and granted role names — `GET .../dataPermissions` |
| `createDataPermission(dto)` | Create a data permission (`DataPermissionDto`; policies/grants in the DTO are ignored by the backend — add them via the dedicated calls) — `POST .../dataPermissions` |
| `deleteDataPermission(permissionId)` | Delete a data permission incl. its policies and grants — `DELETE .../dataPermissions/{permissionId}` |
| `createDataPolicy(permissionId, policyDto)` | Add a policy (`DataPolicyDto`: targetCkTypeIds, actions, scope `All`/`OwnedOnly`, enforcementMode `Enforce`/`AuditOnly`) — `POST .../dataPermissions/{permissionId}/policies` |
| `deleteDataPolicy(permissionId, policyRtId)` | Remove a policy — `DELETE .../dataPermissions/{permissionId}/policies/{policyRtId}` |
| `setDataPolicyEnforcementMode(permissionId, policyRtId, mode)` | Flip a policy between `Enforce` and `AuditOnly`. Sends the bare mode string as a JSON body (`JSON.stringify(mode)` with explicit `Content-Type: application/json`) — `PUT .../policies/{policyRtId}/enforcementMode` |
| `grantDataPermissionToRole(permissionId, roleName)` | Grant the permission to a role (server-side effect is immediate) — `PUT .../dataPermissions/{permissionId}/roles/{roleName}` |
| `revokeDataPermissionFromRole(permissionId, roleName)` | Revoke the permission from a role — `DELETE .../dataPermissions/{permissionId}/roles/{roleName}` |

### BotService

Manages background jobs and repository operations.

**Tenant addressing (AB#5060).** The five tenant-securing verbs address their tenant through a
**route segment** — `{botServices}{tenantId}/v1/jobs/…` — the same
`{serviceUrl}{tenantId}/v1/…` shape `AssetRepoService` and `IdentityService` use. The tenant is an
explicit method argument rather than the ambient `TENANT_ID_PROVIDER` route tenant, because these
operations legitimately target a **child** tenant (backing up / restoring a child from the Child
Tenants list); the bot service's tenant controller permits that via
`[AllowParentTenantAdministration]`. Do not reintroduce `?tenantId=` here: as a query parameter the
call is invisible to the bot service's transport tenant gate, which is the cross-tenant hole
AB#5060 closes. The `system/v1/jobs/…` variants for these five operations no longer exist
server-side — stage three of AB#5060 removed them.

Three calls stay on `system/v1/jobs/…` deliberately — the backend gave them no tenant route:
`downloadJobResultBinary` and `getJobStatus` (a Hangfire job id is global to the instance, so these
are instance-scoped, not tenant-scoped) and the deprecated multipart `restoreRepository`. Because a
system route carries no route tenant, the transport tenant gate does not apply to them; they are
guarded by the job API scope alone (`OctoApiReadOnly` / `OctoApiFullAccess`). The tenant-admin
backup flow therefore works end to end — but knowing a job id is enough to fetch its artifact from
any tenant, which is a backend decision (AB#5060 deliberately left the download unmarked), not
something the frontend can or should compensate for.

| Method | Route | Description |
|--------|-------|-------------|
| `runFixupScripts(tenantId)` | `POST {tenantId}/v1/jobs/run-fixup-scripts` | Run fixup scripts |
| `dumpRepository(tenantId, includeArchiveData?)` | `POST {tenantId}/v1/jobs/dump-repository` | Create repository dump. `includeArchiveData` (default `false`, AB#4231) additionally bundles the tenant's CrateDB archive row data → larger `.octobak.zip` instead of `.tar.gz`. |
| `restoreRepository(tenantId, dbName, file)` | `POST system/v1/jobs/restore-repository` | Restore from dump. **Deprecated** — use `TusUploadService.startUpload()`; no tenant route exists |
| `downloadJobResultBinary(tenantId, jobId)` | `GET system/v1/jobs/download` | Download job result as Blob (system-only, see above) |
| `getJobStatus(jobId)` | `GET system/v1/jobs` | Get job status (system-only, see above) |
| `startExportArchiveData(tenantId, archiveRtId, window?)` | `POST {tenantId}/v1/jobs/export-archive-data` | Start archive-data export job (AB#4230). Optional `TimeWindowDto` window scopes to `[fromUtc, toUtc)`; omit for whole archive. Returns `{ jobId }`. |
| `startImportArchiveDataWithUpload(tenantId, archiveRtId, file, mode, onProgress?)` | TUS `{tenantId}/v1/tus-upload` → `POST {tenantId}/v1/jobs/import-archive-data-from-upload` | TUS-upload a ZIP then start archive-data import job (AB#4230). `mode` is `ImportStrategyDto` (InsertOnly/Upsert). Returns `{ jobId }`. |

Both hops are tenant-routed since stage 3 of AB#5060. The sink used to be `system/v1/tus-upload`
with the tenant sent only as upload metadata, which the bot service's transport gate never saw and
which bound nothing — the file was stored flat under its tus file id and no consumer read the
metadata back. The service now stages uploads under the tenant's own directory. Build the endpoint
with `buildTusEndpoint(botServicesUrl, tenantId)` rather than concatenating it, so the tenant segment
stays escaped.

### CkMethodOperationService (AB#8448, Feature F3.6)

Reads and follows the operations of **asynchronous CK methods** (`execution.mode: async`) through
`runtime.operations` of the tenant GraphQL endpoint (AB#8444). Document: `graphQL/getCkMethodOperations.graphql`
(the `CkMethodOperation*` types and `RuntimeModelQuery.operations` were added to `schema.graphql` surgically from a
local asset repository introspection, 2026-11-14, asset repository `main` with AB#8444; they are static asset-repository
GraphQL types, not part of a CK model, so they carry no CK model version). Reads use `fetchPolicy: 'no-cache'` and `OCTO_SILENT_ERRORS` — the caller shows
the state, so an expired operation or a network outage never loops error toasts.

| Member | Description |
|--------|-------------|
| `getOperation(operationId)` | One operation; `OPERATION_NOT_FOUND` (unknown, expired after 7 days, or foreign) throws `CkMethodOperationNotFoundError` |
| `listOperations({ allOwners?, methodId?, state?, since?, skip?, take? })` | One page, newest accepted first. `allOwners` = every caller's operations (tenant administrators, `AdminPanelManagement`) |
| `follow(operationId, { retryAfterSeconds? })` | Observable of `update` / `notFound` / `connectionLost` / `readFailed` events. First read after `retryAfterSeconds` of the handle (at once without one, e.g. after a reload), then every `max(retryAfterSeconds, 2 s)` (default 5 s). Transient read failures (network, status 0, 408, 429, 5xx — `isTransientError`) back off exponentially up to 60 s (`connectionLost`); a permanent one (GraphQL error, other 4xx) ends with `readFailed`. `CK_METHOD_OPERATION_POLLING` overrides the limits. Completes on SUCCEEDED / FAILED, `notFound` and `readFailed`; unsubscribing stops polling. **No time limit** — the state decides |
| `CkMethodOperationService.isFinal(state)`, `isHandlerLost(op)`, `parameter(list, name)`, `isNotFoundError(error)` | Helpers; a lost handler is `FAILED` + `METHOD_OUTCOME_UNKNOWN` + `reason = handler-lost` (never re-run by the platform) |

**Target tenant (AB#8985).** `getOperation(id, { tenantId })`, `listOperations({ tenantId, … })` and
`follow(id, { tenantId, … })` read the operations of another tenant than the route tenant: a parent tenant administrator
follows the backup of a child tenant (`System.Bot/TenantRepository.*` and `runtime.operations` of a child are allowed for
the parent's user token since AB#8986; a missing role answers `METHOD_FORBIDDEN` / `not-authorized`, a tenant that is no
child any more `METHOD_FORBIDDEN` / `tenant-not-allowed` or HTTP 403 "is not an existing child tenant"). The read keeps
the host's Apollo client (links, token) and sets the Apollo context `uri` to `{assetServices}tenants/{tenantId}/GraphQL`
(`tenantGraphQlContext` / `tenantGraphQlUri` in `shared/tenant-graphql-target.ts`, exported for a host's own operations,
such as the Studio's dump mutation). `apollo-angular`'s `HttpLink` prefers the context `uri` over the one it was created
with. The context also carries `httpContext` with `MM_CALLER_HANDLED_STATUSES = [403]` (no global toast; the caller
words the refusal) and `queryDeduplication: false`: Apollo deduplicates in-flight queries by document and variables only,
not by `uri`, so two concurrent reads of different tenants with the same variables would share one request and one answer
(pinned in `ck-method-operation.service.spec.ts` with a real Apollo client). Without `tenantId` the context is exactly
`{ [OCTO_SILENT_ERRORS]: true }`, as before.

`ck-method-operation-view.ts` maps an operation to the `OperationProgressView` of `mm-operation-progress`
(`@meshmakers/shared-ui`): `toOperationProgressView(operation, registry, { connectionLost?, canDownload?, canStartNew? })`,
`notAvailableOperationView(label)`, `ckMethodOperationLabel(methodId, registry)`. The host supplies the plain-language
texts per method id (`CkMethodOperationTextRegistry`: method label, stage codes, declared error codes); unknown codes are
shown as the code. A SUCCEEDED operation is shown at 100 % (the record keeps the last progress report).
`CkMethodOperationItem` is the operation type (`CkMethodOperationDto` is the generated schema type).

`BotService.downloadOperationArtifact(tenantId, downloadPath)` downloads the result of the dump method
`System.Bot/TenantRepository.Dump-1`: the operation result carries `downloadPath = {tenantId}/v1/jobs/download?id={jobId}`
(tenant route of the job download, never `system/v1/jobs`). Only that path shape for that tenant is accepted.

Job flows that still run on `system/v1/jobs` (`JobManagementService`, restore, exports) are unchanged until their job
types move to async methods (AB#8447). `BotService.dumpRepository` is no longer used for backups by the Refinery Studio
(the Child Tenants backup runs the dump method on the child tenant since AB#8985); it stays for other hosts.

### JobManagementService

High-level job management with progress UI.

| Method | Description |
|--------|-------------|
| `downloadJobResult(tenantId, jobId, fileName)` | Download and save job result |
| `waitForJob(jobId, title, operation)` | Wait for job with progress dialog |

### FileDownloadService

Authenticated browser downloads (AB#6179, epic AB#6171 decision D9). Fetches through `HttpClient`, so the
host's `authorizeInterceptor` attaches the bearer (it covers every URL under the configured service URIs,
e.g. `config.assetServices`), then saves the `Blob` through a temporary anchor. Never `window.open(rawUrl)`:
a new tab carries no token and the asset repository answers 403 (AB#5268), and popup blockers swallow it.

| Member | Description |
|--------|-------------|
| `downloadBinary(ref, { tenantId?, fallbackFileName? })` | Download a `BinaryReference` (`BINARY_LINKED` value / `LargeBinaryInfo`). Uses `downloadUri`, else builds `{assetServices}{tenant}/v1/largeBinaries?largeBinaryId={binaryId}` (tenant from `TENANT_ID_PROVIDER` unless given). Throws `BinaryDownloadUnavailableError` when no URL can be built. Owner-agnostic: no lookup of the owning CK type. |
| `downloadUrl(url, fallbackFileName?, contentType?)` | Download any authenticated URL |
| `fetchBlob(url)` | `HttpResponse<Blob>` for previews |
| `saveBlob(blob, fileName)` | Hand a blob to the browser as a download |
| `buildLargeBinaryUri(binaryId, tenantId?)` | The asset repository download URL, or `null` |
| `parseContentDispositionFileName(header)` (function) | RFC 6266/5987 file name, `filename*` wins |

File name order: `Content-Disposition` (only visible cross-origin when the server lists it in
`Access-Control-Expose-Headers`) → the reference's stored `filename` → `fallbackFileName` → `download`.
A response typed `application/octet-stream` is re-typed with the stored `contentType`.

Note the two value shapes: typed GraphQL fields (`content { … downloadUri }`) carry `downloadUri`; the generic
`attributes { value }` projection serialises the stored `EntityBinaryInfo` as `{ binaryId, filename,
contentType, size }` without a link — hence the `binaryId` fallback.

### FilesClientService

Bytes client of the platform file system (AB#6178, aligned with the asset-repo contract as built in AB#6230;
backend S2 AB#6174, zip AB#6225; epic AB#6171). Only file bytes go through REST
(`{assetServices}{tenant}/v1/files`); metadata — roots, folder listings, create root/folder, rename, move,
delete, linked entities — is generic GraphQL against `System.Files` (decision Q1). Builds on
`FileDownloadService` for the bearer blob save.

| Member | Endpoint / behaviour |
|--------|-------------|
| `detectCapabilities(tenantId?)` | `GET capabilities` once per tenant → `FilesCapabilities { available, apiVersion, maxUploadBytes, zipDownload, zipMaxFiles, zipMaxBytes, previewMaxBytes, recursiveDelete, folderStats, reservedRootNames }`. 404/405/501 and 403 (token without the API scope) = `{ available: false }` silently (cached); transient errors are not cached. Missing feature flags default to `false`, missing `reservedRootNames` to `FILES_RESERVED_ROOT_NAMES` (`capabilities`, `items`, `stats`, `zip`) |
| `upload(root, folderPath, file, conflict \| { conflict?, createFolders?, name? }, tenantId?)` | `PUT {root}/{path…}/{name}?conflict=fail\|replace\|keepBoth[&createFolders=true]` (raw body, `Content-Type` = file type). Emits `{ type: 'progress' }` then `{ type: 'done', item: FileEntry }`; unsubscribe cancels. Without `createFolders` a missing folder is 404 PATH_NOT_FOUND |
| `uploadToFolder(folderRtId, file, { conflict?, name?, tenantId? })` | `POST items/{rtId}/content?name=&conflict=` (the Studio works with rtIds) |
| `replaceContent(fileRtId, blob, tenantId?)` | `PUT items/{rtId}/content` — new content, rtId and links stay |
| `download(root, path, fileName?, contentType?, tenantId?)` / `downloadById(rtId, …)` | `GET {root}/{path…}` / `GET items/{rtId}/content` as blob, saved under the `Content-Disposition` name |
| `fetchContent(root, path, tenantId?)` / `fetchContentById(rtId, tenantId?)` | Blob for previews, sent with `?inline=true`. Inline is a server allow-list (images except SVG, audio, video, PDF, text/plain, CSV, JSON); everything else comes as attachment + sandbox CSP. Honour `previewMaxBytes` |
| `downloadZip(items[] \| { items?, rtIds? }, fileName?, tenantId?)` | `POST zip` with body `{ items, rtIds?, fileName? }`; folders recursive. Saved under the server's `Content-Disposition` name → `fileName` → `files.zip`. Limits are checked before the first byte (413 LIMIT_EXCEEDED) |
| `folderStats(root, path?, tenantId?)` / `folderStatsById(rtId, tenantId?)` | `GET stats?root=&path=` / `GET items/{rtId}/stats` → `FolderStats { folders, files, bytes, linkedFiles, hiddenEntries, complete, linkedSamples[{ rtId, name, path, entities[{ rtId, ckTypeId, displayName }] }] }` — deep, as visible to the caller; `hiddenEntries` = entries a delete would include but the caller cannot see |
| `itemUrl(root, path)` / `itemContentUrl(rtId)` | URLs; segments encoded one by one; `.`/`..` segments, an empty root, a root named `capabilities`/`items`/`stats`/`zip` (case-insensitive) or a path-like rtId throw `FilesPathError`; so does an upload `name` with `/` |
| `parseFilesProblem(error)` (function) | `HttpErrorResponse` → `FilesProblem { status, code, detail }`; `code` from problem details (`code`, else an UPPER_CASE `title`); a bare 403/413 (e.g. the ingress body limit) → `FORBIDDEN`/`LIMIT_EXCEEDED` |
| `filesGraphQlErrorCode(error)` (function) | `extensions.code` of a `System.Files` GraphQL mutation error (Apollo 4 `CombinedGraphQLErrors.errors` or a raw array) |

`FileEntry` = `{ rtId, ckTypeId, kind: 'file'|'folder'|'root', name, root?, path?, parentRtId?, size?, contentType?,
binaryId?, createdAt?, changedAt?, createdBy?, replaced }` (dates as ISO strings). Error codes (`FilesErrorCode`):
REST ROOT_NOT_FOUND / PATH_NOT_FOUND (404, also for entries hidden by data permissions), AMBIGUOUS_PATH (409,
legacy duplicate names — address by rtId), NAME_CONFLICT, NOT_A_FOLDER, NOT_A_FILE (409), LIMIT_EXCEEDED (413),
FORBIDDEN (403), INVALID_NAME / INVALID_REQUEST (400). GraphQL (`extensions.code`) answers NAME_CONFLICT, INVALID_NAME,
FORBIDDEN (also root creation without `FileManagement`), INVALID_REQUEST (e.g. single-parent rule: a move must DELETE
the current parent together with the CREATE), LIMIT_EXCEEDED (delete cap `MaxDeleteEntries`, default 2,000 entries per
mutation) and only there RESERVED_NAME (`capabilities`, `items`, `stats`, `zip`, `ReportingAssets_*` on root
creation), PROTECTED_ROOT, MOVE_INTO_ITSELF. Root lookup by well-known name is case-insensitive on the server.

Downloads, previews and zips are received as **in-memory blobs** before they are saved (D9: bearer download, no
`window.open`) — the UI must respect `previewMaxBytes` and `zipMaxBytes` instead of relying on the browser to stream.

400/403/404/409/413 are marked `MM_CALLER_HANDLED_STATUSES`: the global error toast stays quiet, the caller shows
them (read the reason with `parseFilesProblem`). Blob requests (download, preview, zip) deliver their error body as
a `Blob`; the client rethrows the `HttpErrorResponse` with the parsed problem as body, so the helper works there too.

**Not in this library (gap, AB#6230):** typed GraphQL documents for `System.Files` (roots, children, create,
rename, move, delete). The `schema.graphql` snapshot carries no `SystemFiles*` types yet, and the SECRET guard
spec validates inline `gql` documents against it, so they would need a schema-domain merge
(`scripts/merge-schema-domain.mjs --prefix SystemFiles`) from a tenant with System.Files 1.0.0 first — do it
together with the Refinery Studio schema (same tenant, same pass). Until then the Studio owns those documents.
Rules for them: page children by cursor and `pageInfo.hasNextPage` (not `totalCount`); nested counts use
`children(first: 1) { totalCount }` — `first: 0` hits an engine `$slice` bug; delete of a root/folder is
recursive on the server (`runtimeEntities.delete`), no client walk; move = update `parent` with DELETE old +
CREATE new.

### CommunicationService

Manages adapter deployment, pipeline execution, and pipeline debugging.

| Method | Description |
|--------|-------------|
| `enableCommunication(tenantId)` | Enable Communication feature (AB#4215) — `POST {communicationServices}{tenantId}/v1/communication/enable` |
| `disableCommunication(tenantId)` | Disable Communication feature (reversible flag flip; refused with 409 while deployment sites or workloads are still deployed, AB#4255) — `POST {communicationServices}{tenantId}/v1/communication/disable` |
| `deployTrigger(tenantId)` | Deploy all data pipeline triggers |
| `deployAdapterConfigurationUpdate(tenantId, adapterRtId, adapterCkTypeId)` | Deploy adapter config update |
| `deployPool(tenantId, poolRtId)` | Deploy a deployment site (`System.Communication/DeploymentSite`, formerly `Pool`) — `POST {communicationServices}{tenantId}/v1/deploymentsite/deploy?deploymentSiteRtId=…` (System.Communication 4.x, AB#5842; method name kept) |
| `undeployPool(tenantId, poolRtId)` | Undeploy a deployment site — `POST …/v1/deploymentsite/undeploy?deploymentSiteRtId=…` |
| `deployWorkload(tenantId, workloadRtId)` | Deploy one workload (Adapter, Application, AdapterPool) on its hosting site — `POST …/v1/deploymentsite/workloads/deploy?workloadRtId=…` |
| `undeployWorkload(tenantId, workloadRtId)` | Undeploy one workload — `POST …/v1/deploymentsite/workloads/undeploy?workloadRtId=…` |
| `executePipeline(tenantId, pipelineRtId)` | Execute pipeline manually |
| `deployPipelineDefinition(tenantId, adapterRtId, adapterCkTypeId, pipelineRtId, pipelineCkTypeId, definition)` | Deploy pipeline definition (NB: force-enables debug) |
| `setPipelineDebugging(tenantId, pipelineRtId, enabled)` | Toggle pipeline debug capture via `PATCH /pipeline/{id}/debug` — persists the flag exactly + re-pushes the adapter without force-enabling (use this, not a redeploy, to enable/disable debug) |
| `wakeWorkload(tenantId, workloadRtId)` | Wake an on-demand workload that has scaled to zero (`POST /adapter/{id}/wake`). No-ops for AlwaysOn / already-running workloads, so the caller needs no lifecycle state. **Resolves only when the workload is ready** — up to the controller's wake budget (default 60s), so show progress, not a spinner |
| `rotateAdapterServiceAccountSecret(tenantId, adapterRtId)` | Rotate the client secret of the adapter's pipeline service account (`POST /adapter/{adapterRtId}/serviceAccount/rotateSecret`, AB#5032). Route takes the **plain rtId**, not a composite RtEntityId — `Adapter` is polymorphic and the controller resolves it via the tenant's adapter list. Returns `RotateServiceAccountSecretResultDto`, which **carries no secret by design**; `requiresPipelineRedeploy` + `message` are the substance and must reach the user, because a running adapter keeps presenting the withdrawn secret until its data flows are redeployed. Throws (never returns a default) when the URL is unconfigured or the call fails. A blueprint cannot do this — the secret attribute is runtime state |
| `deployDataFlow(tenantId, dataFlowRtId)` | Deploy data flow |
| `undeployDataFlow(tenantId, dataFlowRtId)` | Undeploy data flow |
| `deployNotificationSubscription(tenantId, subscriptionRtId)` | Deploy a notification subscription; also deploys the notification engine if needed — `POST {communicationServices}{tenantId}/v1/notifications/subscriptions/{rtId}/deploy` |
| `undeployNotificationSubscription(tenantId, subscriptionRtId)` | Undeploy a notification subscription; its preferences are kept — `POST {communicationServices}{tenantId}/v1/notifications/subscriptions/{rtId}/undeploy` |
| `syncNotificationSchedule(tenantId, preferenceRtId?)` | Bring the notification schedule in line after a preference is saved or deleted: only that preference when its rtId is given, otherwise the whole tenant — `POST {communicationServices}{tenantId}/v1/notifications/schedule/sync[?preferenceRtId=]` |
| `getPipelineStatus(tenantId, pipelineRtId, pipelineCkTypeId)` | Get deployment status |
| `getPipelineSchema(tenantId, adapterRtId, adapterCkTypeId)` | Get JSON Schema for adapter |
| `getPipelineExecutions(tenantId, pipelineRtId, pipelineCkTypeId, skip, take, options?)` | Get execution history |
| `getLatestPipelineExecution(tenantId, pipelineRtId, pipelineCkTypeId, options?)` | Get latest execution |
| `getPipelineExecutionDebugPointNodes(tenantId, pipelineRtId, pipelineCkTypeId, executionId, options?)` | Get debug point tree |
| `getDebugPoint(tenantId, pipelineRtId, pipelineCkTypeId, executionId, nodeId, options?)` | Get data at debug point |

**CK methods with REST fallback (AB#10949).** The twelve writes below run their `System.Communication` CK method
through GraphQL first and use the REST route of the table above only as a fallback; the routes are deprecated
(wave "Communication 3") and go away with F6.2 (AB#5707).

| Library method | CK method (GraphQL mutation) |
|----------------|------------------------------|
| `deployPool` / `undeployPool` | `DeploymentSite.Deploy-1` / `Undeploy-1` (`systemCommunicationDeploymentSites.deploy` / `undeploy`) |
| `deployWorkload` / `undeployWorkload` / `wakeWorkload` | `Deploy-1` / `Undeploy-1` / `Wake-1` of `DeployableWorkload`, on the concrete type (`systemCommunicationAdapters` / `Applications` / `AdapterPools`) |
| `deployDataFlow` / `undeployDataFlow` | `DataFlow.Deploy-1` / `Undeploy-1` |
| `deployTrigger` | `PipelineTrigger.DeployAll-1` (static) |
| `deployAdapterConfigurationUpdate` | `Adapter.DeployUpdate-1` |
| `rotateAdapterServiceAccountSecret` | `Adapter.RotateServiceAccountSecret-1` (result without secret, mapped to `RotateServiceAccountSecretResultDto`) |
| `executePipeline` | `Pipeline.Execute-1` (`input` = the REST body, serialized the same way; result mapped to `id` / `dateTime`) |
| `deployPipelineDefinition` | `Pipeline.Deploy-1` (`adapterRtId`, `pipelineDefinition`) |

- The rule is the shared `CkMethodFallback` (`shared/ck-method-fallback.ts`), the same as the identity user methods: a
  schema without the method or `METHOD_HANDLER_NOT_AVAILABLE` completes the request through REST and keeps that
  operation on REST for the tenant for the session (one `console.info` without request values, no toast); every other
  method error rejects with `CkMethodError` (`code`, `parameters`, `message` = the controller's `message` parameter,
  else the gateway text) and is never retried through REST. Mutations run silently (`OCTO_SILENT_ERRORS`), without
  cache and with `errorPolicy: 'none'`.
- The method goes to the host's Apollo client, i.e. the current tenant of `TENANT_ID_PROVIDER`; a call for another
  tenant, or a host without Apollo or without the provider, uses REST.
- `deployWorkload`, `undeployWorkload` and `wakeWorkload` take an optional trailing `workloadCkTypeId`; without it the
  type is read once (`communicationWorkloadType`). A workload whose type cannot be read goes to REST for that call.
- `deployWorkload` now returns `WorkloadDeployOutcome` (`warning`, on both paths: the method result or the REST `200`
  body; `null` for none). Callers that ignored the former `void` stay source-compatible.
- Pages read the failure text of both paths with `ckMethodOrRestErrorMessageOf(error)` and the REST status (a
  method error's `reason` parameter mapped to 422/404/400) with `ckMethodOrRestStatusOf(error)`.
- Method timeouts are the server's (DataFlow 300 s, DeploymentSite.Undeploy 120 s, ...); the promise resolves only
  when the method answered, so a page keeps its busy state until then.

The four pipeline debug reads take `options?: PipelineDebugRequestOptions`. `{ optional: true }` sends the request
with `MM_OPTIONAL_REQUEST` (shared-services): a failure at network level (status 0, e.g. an error response without
CORS headers) is not reported as a lost backend, so a host's "backend not reachable" overlay stays for its main calls;
the error is still thrown for the caller to show in place. Without options the requests behave as before.

### Notification subscriptions (AB#2585)

**Entry point (AB#9650):** import the notification API from `@meshmakers/octo-services/notifications` — it is the
only public path. The deprecated names on `@meshmakers/octo-services` were removed in AB#9654 (**breaking** for a
consumer still on the old path; Refinery Studio and energy-community switched first). How it is built, and why:

- The code still lives in the primary entry point (`src/lib/notifications/`). ng-packagr refuses an import cycle
  between entry points, and the notification code needs primary internals (generated GQL services, `CommunicationService`,
  `IdentityService`, `GraphQL`, `TENANT_ID_PROVIDER`, ...), so the primary cannot re-export the secondary.
- `public-api.ts` exports every symbol only as an internal alias `ɵX` (not public API, never import it in an app).
  `notifications/src/public-api.ts` re-exports the `ɵX` aliases under their own names. `notifications-entry.spec.ts`
  fails when a symbol of `lib/notifications` is missing from one of the two lists, and when a plain notification name
  reappears on the primary entry point — add a new export in both places.
- **No `@meshmakers/shared-ui` at runtime.** Every app imports octo-services eagerly; a value import of shared-ui
  here drags shared-ui and Kendo (grid, inputs, dateinputs, dropdowns, layout, conversational-ui) into the initial
  bundle of every app (maco-app 2.37 MB -> 5.56 MB, AB#9650). The schedule check therefore uses `cron-parser` directly:
  `nextCronExecutions(cron, count)` has the contract of shared-ui `CronParserService.getNextExecutions` (6 fields,
  empty list when invalid; equivalence pinned in `notification-schedule.spec.ts`), injected through
  `NOTIFICATION_NEXT_EXECUTIONS` (default `nextCronExecutions`; tests provide their own). Lint enforces it:
  `@typescript-eslint/no-restricted-imports` in `eslint.config.js` refuses any import or re-export of
  `@meshmakers/shared-ui` and its secondary entry points (`@meshmakers/shared-ui/*`) in shipped octo-services code,
  both entry points, except `import type` / `export type` (specs are exempt). Proof (AB#9654): a scratch file with
  `import { CronParserService } from '@meshmakers/shared-ui';` fails `npm run lint:octo-services`.

The single source of truth for screens that manage `System.Notification` subscriptions and their recipients. The
Refinery Studio and the EnergyCommunity app each keep their own screens; what a recipient is, how its status reads,
which schedules are allowed and what a write does around the GraphQL call lives here once. There is no shared screen on
purpose: the screens differ per app (the Studio creates and edits subscriptions, EC only deploys them and manages
recipients), the behaviour does not.

The behaviour follows established products (Kubernetes, Jira filter subscriptions, Grafana contact points), decided
2026-10-20:

- **A recipient is one user for its whole life.** Editing changes the schedule and the time zone only; another user
  means delete and add (like the immutable `roleRef` of a RoleBinding). A delivery state recorded for another user still
  reads as not run.
- **No start option.** A new recipient's first mail lists what the query returns now, later mails only new or changed
  rows (`skipExistingRows: false`). Older preferences keep the value they have; nothing rewrites it.
- **Status on two axes**: `active` (the subscription is deployed) and `health` `OK` / `NOT_RUN` / `ERROR`, with a
  `problem` (`USER_DELETED`, `INVALID_SCHEDULE`, `RUN_FAILED` + `detail`).
- **Schedules**: `NOTIFICATION_SCHEDULE_TYPES` for the `scheduleTypes` of `mm-cron-builder`, `NOTIFICATION_DEFAULT_CRON`;
  a cron that is empty, never fires or fires more than once a minute is refused.

| Export | What it is |
|--------|-------------|
| `NotificationSubscriptionService` | `getSubscriptions` (summary with health), `getSubscription`, `deploy` / `undeploy`, `getRecipients(subscriptionRtId, { skip, take, sort, searchText })` (rows with user, user label and status; the search matches the user label), `getRecipient(rtId, subscriptionDeployed)`, `loadUsers()`, `scheduleIssue(cron)`, `getTemplateSubscriptions`, `getQuerySample` |
| `addRecipient(tenantId, subscription, { subjectId, cronExpression, timeZone })` | Refuses a user who already is a recipient or a schedule with an issue (`NotificationRecipientRefusedError`, `reason` `DUPLICATE` with `existingRtId`, or the schedule issue), creates the preference, then syncs its schedule |
| `updateRecipient(tenantId, rtId, { cronExpression, timeZone })` | Writes the schedule and the time zone only, then syncs |
| `deleteRecipients(tenantId, recipients)` | Deletes the preferences (throws when that fails), erases their delivery states, syncs. A failed erase or sync comes back in the result (`deliveryStateError`, `scheduleSyncError`), so the caller can say "deleted, but ..." |
| `NotificationRecipientCandidatesService`, `NOTIFICATION_RECIPIENT_CANDIDATES` | The users a recipient can be. Default: the identity API (admin list with e-mail for `UserManagement`, the directory otherwise). `GraphQlNotificationRecipientCandidatesService` (`runtime.systemIdentityUser`, id = rtId = preference `subjectId`) stays for now but returns no users to callers without `UserManagement` once the identity administration data policy runs in Enforce (AB#10521); every app uses the default (the directory needs no role, only a token of the tenant). No app provides it any more |
| `notificationRecipientStatus`, `notificationSubscriptionHealth`, `notificationErrorText` | The status rules |
| `notificationScheduleIssue`, `withScheduleTimeZone`, `notificationTimeZones`, `browserTimeZone` | The schedule rules |
| `nextCronExecutions`, `NOTIFICATION_NEXT_EXECUTIONS` | Next run times of a 6-field cron (`cron-parser`), and the token the service reads them through |
| `unknownNotificationPlaceholders`, `placeholderList`, `notificationColumnPath` | The placeholder rule: the body may use `${count}` and the query columns, the subject `${count}` only. The message text stays in the app |
| `renderNotificationPreview`, `formatNotificationCell` | Subject and body as the engine renders them (`NotificationDigest.Render`) |

The users of a tenant are loaded once and kept for 60 seconds (pages, searches, sorts and the edit form share one load; a failed load is not kept). The key is the tenant `TENANT_ID_PROVIDER` reports when the load starts, the same one the candidate sources load from, so a caller cannot file users under a tenant other than the source's; while it reports none, every call loads them. Callers that ask while a load is running share it, however long it takes; the 60 seconds count from when it succeeded.

Every write that changes when a recipient gets mail ends with `CommunicationService.syncNotificationSchedule` for that
preference, inside the service; a screen never calls the sync itself. A failed sync does not undo the write.

`getQuerySample` returns `null` when the query cannot run through GraphQL: the asset repository refuses columns that
navigate deeply (`ASSET1006`) although the engine runs them.

### ReportingService

Tenant feature toggle for the Reporting feature (AB#4215). Backed by
`config.reportingServices`.

| Method | Description |
|--------|-------------|
| `enableReporting(tenantId)` | Enable Reporting feature — `POST {reportingServices}{tenantId}/v1/reporting/enable` |
| `disableReporting(tenantId)` | Disable Reporting feature (reversible flag flip, report data is kept; precondition for tenant delete/detach, AB#4255) — `POST {reportingServices}{tenantId}/v1/reporting/disable` |

Throws when `reportingServices` is not configured; HTTP errors propagate to the caller.
An empty `reportingServices` URL means reporting is not part of the installation (AB#4884).

### AiService

Tenant feature toggle for the AI Services feature (AB#4884). Backed by
`config.aiServices`; an empty URL means the AI service is not part of this
installation — both methods throw before any HTTP call.

| Method | Description |
|--------|-------------|
| `enableAi(tenantId)` | Enable AI Services feature — `POST {aiServices}{tenantId}/v1/aiservice/enable` (refused with 409 while Communication is disabled for the tenant) |
| `disableAi(tenantId)` | Disable AI Services feature (reversible flag flip, AI configuration and session data are kept; precondition for tenant delete/detach, AB#4255) — `POST {aiServices}{tenantId}/v1/aiservice/disable` |

### TusUploadService

Resumable file uploads using the TUS protocol for large database restore operations.

| Method | Description |
|--------|-------------|
| `startUpload(options: TusUploadOptions)` | Upload file and start restore job, returns `{ jobId }`. `TusUploadOptions.restoreArchiveData` (default `false`, AB#4231) opts into restoring CrateDB archive data when the artifact is an `.octobak.zip`; sent as `restoreArchiveData` query param to `restore-from-upload`. |

**403 retry on the job start (AB#5227).** The bot service's tenant gate authorizes a parent
administrator only against an *existing* child tenant, and its hierarchy answer is cached for up to
60 seconds — so a restore right after (re-)creating the tenant can be refused although the tenant is
there. `startUpload` therefore retries a **403** of the `restore-from-upload` call across
`restoreForbiddenRetryDelaysMs` (default 5/10/15/20/25 s, ~75 s total — one TTL plus slack; public so
specs can shorten it). Only the job start is retried — the uploaded artifact is already staged, no
bytes are re-transferred — and every other error propagates immediately. `TusUploadOptions.onStatus`
receives a status line per retry so a progress UI can say why nothing moves. A genuine permission
denial still fails after the ladder, with the server's own reason in the error body.

Two hops, both on the tenant route (AB#5060): the tus transfer goes to
`{tenantId}/v1/tus-upload`, then the restore job is started on
`POST {tenantId}/v1/jobs/restore-from-upload`. Both are gated by the bot service's transport tenant
gate, and both carry `[AllowParentTenantAdministration]` server-side — so `options.tenantId` may be a
child tenant (restoring a child from the Child Tenants list), for the upload as well as the job
start. Until stage 3 the upload went to an ungated `system/v1/tus-upload` sink.

`buildTusEndpoint` (exported from `tus-upload.service.ts`) builds the upload URL for both callers;
`bot-service.ts` imports it rather than repeating the concatenation. It is exported so the route can
be asserted directly — specs stub the tus transfer out, since it needs a real tus server, and a
stubbed transfer hides the URL.

---

## GraphQL-Based Services

### CkTypeSelectorService

Query Construction Kit types.

```typescript
// Get types with filtering
service.getCkTypes({
  ckModelIds: ['System.Core'],  // Optional: filter by models
  searchText: 'Customer',       // Optional: search filter
  first: 50,                    // Page size (default: 50)
  skip: 0                       // Offset for pagination
}).subscribe(result => {
  console.log(result.items);      // CkTypeSelectorItem[]
  console.log(result.totalCount); // Total count
});

// Get single type by rtCkTypeId
service.getCkTypeByRtCkTypeId('OctoSdkDemo/Customer')
  .subscribe(item => console.log(item));

// Get derived types of a base type
service.getDerivedCkTypes('OctoSdkDemo/BaseEntity', {
  searchText: '',
  ignoreAbstractTypes: true
}).subscribe(result => console.log(result.items));
```

### CkTypeAttributeService

Get attributes for CK types and records.

```typescript
// Get type attributes
service.getCkTypeAttributes('OctoSdkDemo-1.0.0/Customer-1')
  .subscribe(attrs => console.log(attrs));

// Get record attributes
service.getCkRecordAttributes('OctoSdkDemo-1.0.0/StatusRecord-1')
  .subscribe(attrs => console.log(attrs));
```

### CkModelService

Check model availability and versions.

```typescript
// Check if model exists
const available = await service.isModelAvailable('System.UI');

// Check minimum version
const hasMinVersion = await service.isModelAvailableWithMinVersion('System.UI', '1.2.0');

// Get model version
const version = await service.getModelVersion('System.UI');
```

### AttributeSelectorService

Get available query columns for a CK type.

```typescript
service.getAvailableAttributes('OctoSdkDemo/Customer', 'name')
  .subscribe(result => {
    console.log(result.items);      // Available columns
    console.log(result.totalCount);
  });
```

---

## Construction Kit ID Types

There are different ID types in the Construction Kit system. It's critical to use the correct one depending on the context:

### CkTypeId Fields

| Field                       | Example                        | Purpose                                                  |
|-----------------------------|--------------------------------|----------------------------------------------------------|
| `fullName`                  | `OctoSdkDemo-1.0.0/Customer-1` | Full versioned name including internal version numbers   |
| `semanticVersionedFullName` | `OctoSdkDemo-1/Customer`       | Semantic versioned name (model version, no type version) |

### Runtime IDs (for Runtime Queries)

| Field          | Example                | Purpose                                    |
|----------------|------------------------|--------------------------------------------|
| `rtCkTypeId`   | `OctoSdkDemo/Customer` | **Use this for runtime CK type queries**   |
| `rtCkRecordId` | `OctoSdkDemo/MyRecord` | **Use this for runtime CK record queries** |

### When to Use Which ID

- **`rtCkTypeId`**: Use when querying runtime entities by CK type, storing CK type references, or displaying CK type identifiers to users
- **`rtCkRecordId`**: Use when querying runtime entities by CK record, storing CK record references

### GraphQL Query Examples

```graphql
# Querying types - use rtCkTypeId
query getCkTypes {
  constructionKit {
    types {
      items {
        ckTypeId {
          fullName
        }
        rtCkTypeId  # Use this for runtime queries!
      }
    }
  }
}

# Querying by rtCkTypeId
query getCkTypeByRtCkTypeId($rtCkTypeId: String!) {
  constructionKit {
    types(rtCkId: $rtCkTypeId) {
      items {
        ckTypeId {
          fullName
        }
        rtCkTypeId
      }
    }
  }
}
```

### TypeScript Interface

The `CkTypeSelectorItem` interface uses:

```typescript
export interface CkTypeSelectorItem {
  fullName: string;           // Internal CK type ID
  rtCkTypeId: string;         // Runtime CK type ID - use for queries!
  baseTypeFullName?: string;
  baseTypeRtCkTypeId?: string;
  isAbstract: boolean;
  isFinal: boolean;
  description?: string;
}
```

**Important**: Always use `rtCkTypeId` when:
- Storing CK type references in widget configurations
- Querying runtime entities
- Displaying CK type identifiers in the UI

---

## GraphQL Utilities

### GraphQL Class

Utility class for cursor-based pagination:

```typescript
// Convert offset to cursor (for pagination)
const cursor = GraphQL.offsetToCursor(10); // Returns cursor for offset 10
const cursor = GraphQL.offsetToCursor(0);  // Returns null (no cursor needed)

// Get cursor for position
const cursor = GraphQL.getCursor(5); // Base64 encoded cursor
```

### Ignored Properties

```typescript
// Properties to ignore when processing GraphQL responses
export const GraphQLCommonIgnoredProperties = ['__typename'];

// Properties to ignore when cloning entities
export const GraphQLCloneIgnoredProperties = ['id', 'rtId', 'ckTypeId', '__typename'];
```

---

## Shared DTOs

### TenantDto

```typescript
interface TenantDto {
  tenantId: string;
  database: string;
}
```

### UserDto

```typescript
interface UserDto {
  id?: string;
  userName?: string;
  email?: string;
  emailConfirmed?: boolean;
  phoneNumber?: string;
  phoneNumberConfirmed?: boolean;
  twoFactorEnabled?: boolean;
  lockoutEnd?: string;
  lockoutEnabled?: boolean;
  accessFailedCount?: number;
  roles?: RoleDto[];
}
```

### RoleDto

```typescript
interface RoleDto {
  id?: string;
  name?: string;
  normalizedName?: string;
}
```

### GroupDto

```typescript
interface GroupDto {
  id?: string;
  groupName: string;
  groupDescription?: string;
  roleIds: string[];
  memberUserIds: string[];
  memberExternalUserIds: string[];
  memberClientIds: string[];   // Client members (RtIds) — AB#4183
  memberGroupIds: string[];
}

interface CreateGroupDto {
  groupName: string;
  groupDescription?: string;
  roleIds?: string[];
}

interface UpdateGroupDto {
  groupName: string;
  groupDescription?: string;
}
```

### ClientDto

```typescript
interface ClientDto {
  id?: number;
  clientId?: string;
  clientName?: string;
  description?: string;
  grantTypes?: GrantTypes[];
  scopes?: ClientScope[];
}
```

### IdentityProviderDto

```typescript
interface IdentityProviderDto {
  $type?: number;             // IdentityProviderType enum discriminator
  rtId?: string;
  name?: string;
  description?: string;
  isEnabled: boolean;
  clientId?: string;          // OAuth providers
  clientSecret?: string;      // OAuth providers
  tenantId?: string;          // Azure Entra ID
  authority?: string;         // Azure Entra ID
  host?: string;              // LDAP providers
  port?: number;              // LDAP providers
  useTls?: boolean;           // LDAP providers
  userBaseDn?: string;        // OpenLDAP
  userNameAttribute?: string; // OpenLDAP
  allowSelfRegistration?: boolean;  // Login configuration
  defaultGroupRtId?: string;        // Login configuration
  parentTenantId?: string;          // OctoTenant (cross-tenant auth)
}

enum IdentityProviderType {
  Google = 0, Microsoft = 1, MicrosoftAzureAd = 2,
  MicrosoftActiveDirectory = 3, OpenLdap = 4, Facebook = 5, OctoTenant = 6
}
```

### EmailDomainGroupRuleDto

```typescript
interface EmailDomainGroupRuleDto {
  rtId?: string;
  emailDomainPattern?: string;
  targetGroupRtId?: string;
  description?: string;
}

interface EmailDomainGroupRulesResult {
  emailDomainGroupRules?: EmailDomainGroupRuleDto[];
}
```

### JobDto

```typescript
interface JobDto {
  id: string;
  createdAt: Date | null;
  stateChangedAt: Date | null;
  status: string | null;       // 'Pending' | 'Running' | 'Succeeded' | 'Failed' | 'Deleted'
  reason: string | null;
  errorMessage: string | null;
}
```

### HealthCheck

```typescript
enum HealthStatus {
  Unhealthy = 'Unhealthy',
  Degraded = 'Degraded',
  Healthy = 'Healthy'
}

interface HealthCheckResult {
  title: string;
  data: Map<string, unknown> | null;
  description: string | null;
  status: HealthStatus;
}

interface HealthCheck {
  status: HealthStatus;
  results: HealthCheckResult[];
}
```

---

## Error Handling

### OctoErrorLink

Apollo Link for handling GraphQL errors with user-friendly messages:

```typescript
// Automatically provided when using octo-services
// Shows error messages via MessageService
```

The error link:
- Displays GraphQL errors using `MessageService.showErrorWithDetails()`
- Handles network errors with generic error messages
- Extracts detailed error information from `extensions.OctoDetails`

Operation context flags (all opt-in, set via `context: { … }` on the Apollo call):
- `OCTO_SILENT_ERRORS` — no toast for any error of the operation (best-effort background reads).
- `OCTO_HANDLES_CK_UPGRADE_BLOCKED` (AB#6903) — the caller shows a tenant upgrade guard refusal itself
  (`extensions.code = CK_UPGRADE_BLOCKED`, see `parseCkUpgradeBlockedGraphQlError`); that one error gets no toast,
  all other errors of the operation still do.
- `OCTO_HANDLES_PAGE_OUT_OF_RANGE` (AB#8805) — the caller of a paged query recovers from a page window beyond the
  result set itself (page 1 once). Errors carrying `INCOMPLETE_SLICE` in `extensions.code` or `extensions.codes`
  (`isIncompleteSliceGraphQlError`) get no console error and no toast, only one `console.warn`; every other error of
  the operation is still logged and toasted. The same holds for an Apollo 4 `ServerError` (non-2xx answer with
  `application/json`) whose JSON body holds only such errors. `ASSET1002` alone is the asset repository's generic code and is not
  skipped. Combines with the other two flags. octo-ui `OctoGraphQlDataSource.pageOutOfRangeContext` returns it for
  list data sources; the MeshBoard `QueryExecutorService` sets it with `handlesPageOutOfRange: true`.

---

## Testing

### Test Structure

Tests run on Vitest with Angular TestBed (`vi.fn()` / `vi.spyOn`, `MockedObject<T>` for typed mocks):

```typescript
// HTTP Service Test Pattern
import type { Mock } from 'vitest';

describe('AssetRepoService', () => {
  let service: AssetRepoService;
  let httpMock: HttpTestingController;
  let mockConfigService: { config: AddInConfiguration | null; loadConfigAsync: Mock };

  beforeEach(() => {
    mockConfigService = {
      config: {
        assetServices: 'https://api.example.com/',
        // ... other URLs
      } as AddInConfiguration,
      loadConfigAsync: vi.fn().mockName('loadConfigAsync')
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AssetRepoService,
        { provide: CONFIGURATION_SERVICE, useValue: mockConfigService }
      ]
    });

    service = TestBed.inject(AssetRepoService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });
});
```

```typescript
// GraphQL Service Test Pattern
import type { MockedObject } from 'vitest';

type MockCkTypesResult = Apollo.QueryResult<GetCkTypesQueryDto>;

describe('CkTypeSelectorService', () => {
  let service: CkTypeSelectorService;
  let getCkTypesGQLMock: MockedObject<GetCkTypesDtoGQL>;

  beforeEach(() => {
    // A bare object literal is a subset of the class, so cast it — never try to
    // satisfy MockedObject<T> member by member (classes have private fields).
    getCkTypesGQLMock = {
      fetch: vi.fn().mockName('GetCkTypesDtoGQL.fetch')
    } as unknown as MockedObject<GetCkTypesDtoGQL>;

    TestBed.configureTestingModule({
      providers: [
        CkTypeSelectorService,
        { provide: GetCkTypesDtoGQL, useValue: getCkTypesGQLMock }
      ]
    });

    service = TestBed.inject(CkTypeSelectorService);
  });

  // Done-callback tests are written as explicit Promises so Vitest waits for done().
  it('should fetch types', () => new Promise<void>((done) => {
    getCkTypesGQLMock.fetch.mockReturnValue(of(mockResponse as unknown as MockCkTypesResult));

    service.getCkTypes().subscribe(result => {
      expect(result.items.length).toBe(1);
      done();
    });
  }));
});
```

### Running Tests

```bash
# Run all octo-services tests (Vitest on jsdom, no browser needed)
npm run test:octo-services

# Run a single spec (path relative to the workspace root)
ng test @meshmakers/octo-services --watch=false --include=projects/meshmakers/octo-services/src/lib/services/ck-type-selector.service.spec.ts

# Run with coverage
ng test @meshmakers/octo-services --watch=false --coverage
```

---

## Dependencies

- `@angular/common/http` - HTTP client
- `@apollo/client` - GraphQL client; a **peer dependency** (`^4.1.0` — every API used here exists since 4.1; hosts on apollo-angular 14.1 / @apollo/client 4.1, e.g. voest-app, keep installing) because it is imported at runtime (`InMemoryCache`, `ApolloLink`, `onError`, `CombinedGraphQLErrors`)
- `apollo-angular` - Angular Apollo integration
- `graphql` - GraphQL reference implementation; a **peer dependency** (`^16.0.0 || ^17.0.0`, the range apollo-angular and @apollo/client declare) because the public API exposes its `DocumentNode` type (only that type is imported; the specs use `parse` / `buildSchema`). Do not move it to `dependencies` — a second copy of `graphql` breaks `instanceof` checks in Apollo.
- `@meshmakers/shared-services` - Shared services (MessageService, PagedResultDto)
- `@meshmakers/shared-ui` - Shared UI (ProgressWindowService and types); keep **value** imports of it out of code the
  primary entry point loads (AB#9650, see Notification subscriptions)
- `cron-parser` - a **peer dependency** (`^5.10.0`, a direct dependency of every consumer app) for the notification schedule check (`nextCronExecutions`, AB#9650)
