# @meshmakers/octo-ui/entity-forms

Form-driven list, create and edit pages for OctoMesh runtime entities (AB#5522).

The layout of a page — sections, field order, labels, help texts, editors, visibility rules,
list columns, capabilities — comes from the tenant's `System.UI/EntityForm` entities
(System.UI ≥ 2.8.0, seeded by the `System.UI.EntityForms` blueprint). Types without a form, and
tenants without System.UI, fall back to a built-in copy of the seeded `form-default`, so every
CK type gets a usable page.

This is a **secondary entry point**: it imports only the public API of `@meshmakers/octo-ui`
and other packages, and hosts that do not use it keep the primary bundle unchanged.

## Building blocks

| Export | Purpose |
|--------|---------|
| `<mm-entity-page>` (`EntityPageComponent`) | Route component: list, create, edit and singleton flows, save, delete, unsaved-changes guard, breadcrumbs |
| `entityFormRoutes(opts?)` | The three child routes `''` / `new` / `:rtId` of a page |
| `<mm-entity-list>` (`EntityListComponent`) | `mm-list-view` of a resolved form (columns, Copy ID, delete, "New" incl. subtype picker) |
| `<mm-entity-form>` (`EntityFormComponent`) | The form itself (sections, editors, validation, change set) |
| `EntityFormService` | Loads forms + CK metadata (cached per tenant) and resolves the form for a type or form key |
| `EntityFormDataService` | Reads values / secret state / associations; create, update (incl. `clearSecretAttributes`), delete |
| `parseEntityForms`, `pickEntityForm`, `resolveEntityForm`, … | Pure functions behind the service, e.g. for a forms editor |
| `entityFormCatalog(forms)`, `entityFormKey(form)` | Settings overview: one entry per target type whose effective form has a `Category`, with the URL key |
| `pickArchiveCorrectionForm`, `resolveEntityFormDefinition`, `isArchiveCorrectionForm`, `archiveCorrectionFormName` | Archive correction forms (category `ArchiveCorrection`, AB#8591): a form for the data columns of one stream-data archive, see below |
| `EntityFormsMessages`, `DEFAULT_ENTITY_FORMS_MESSAGES` | All UI strings (English defaults; pass `Partial<…>` via `messages`) |
| `ENTITY_FORM_FALLBACK_FORMS`, `provideEntityFormFallbacks`, `selectFallbackForms` | Host-provided built-in forms that apply per type where the resolution would end at `form-default` (see below) |
| `ENTITY_FORM_ACTION_CONFIRMATION` | Optional host hook asked before a delete (e.g. a production-mode check) |
| `ENTITY_FORM_DANGER_CONFIRMATION`, `entityDeleteConfirmation` | Optional host replacement of the delete danger confirmation (AB#5579) |

## Usage

### Routes (recommended)

```ts
import { entityFormRoutes } from '@meshmakers/octo-ui/entity-forms';

export const routes: Routes = [
  {
    path: 'sftp',
    children: entityFormRoutes({
      formKey: 'sftp-configuration',          // or ckTypeId: 'System.Communication/SftpConfiguration'
      breadcrumbUrl: 'communication/sftp',    // optional; adds {{entityFormTitle}} / {{entityName}} crumbs
      canWrite: true,                         // optional; default true
    }),
  },
];
```

The host must provide what the library services expect:

- `provideOctoUi()` — includes `provideMmSharedUi()` (`ConfirmationService`,
  `NotificationDisplayService`, `EntitySelectDialogService` for the reference picker) and
  `CkTypeSelectorDialogService` (subtype picker). Hosts that do not use `provideOctoUi()` must
  call `provideMmSharedUi()` themselves.
- A `<div kendoDialogContainer></div>` (record row dialog, confirmations) and
  `<div kendoWindowContainer></div>` (CK type selector) in the app shell.
- Apollo for the tenant; optionally `TENANT_ID_PROVIDER` (cache scope per tenant) and
  `BreadCrumbService` (breadcrumb labels; skipped when absent).

### Route-parameter contract (stable; used by the Refinery Studio, AB#5523)

| URL (relative to the mount point) | Page state |
|-----------------------------------|------------|
| `''` | List. A **singleton** form skips the list and opens its entity (see below). |
| `new` | Create form. Route data `rtId: 'new'`. |
| `new?type=<rtCkTypeId>` | Create form for a concrete subtype (required for abstract types; set by the list's subtype picker). |
| `:rtId` | Edit form; read-only view when `canWrite` is false or the form has `CanEdit: false`. |
| `:rtId?type=<rtCkTypeId>` | Edit form for an entity of a derived type (set when the list opens such a row). Without it the page detects the type after loading and re-resolves. |

Optional `entityFormRoutes` options for the page heading and list: `title` (route data
`entityListTitle`) replaces the resolved form title as the list heading and breadcrumb label
(e.g. "All configurations" over `System/Configuration`); `titleKey` (route data `entityListTitleKey`) is a
translation key of that heading, resolved through the host's `MM_TRANSLATE` in the active language and again after
a language switch, with `title` as the fallback while the key has no translation; `showTypeColumn` (route data
`entityListTypeColumn`) adds a "Type" column with the display name of each row's CK type: the
`Name` of the type's entity form (`entityFormTypeTitles` / `ckTypeDisplayName`), else
`humanizeCkTypeName` — sentence case with known acronyms and brands (`EMailReceiverConfiguration`
→ "E-mail receiver configuration", `FinApiConfiguration` → "finAPI configuration",
`SftpConfiguration` → "SFTP configuration"; AB#5524). A
**singleton** form is titled with its form name (e.g. "Tenant mode"), never "Edit <entity name>".

Page inputs (bound by `withComponentInputBinding()` from route params / data, otherwise read from
`ActivatedRoute` — params, route data of the route and its ancestors, query params):

| Input | Source fallback | Meaning |
|-------|-----------------|---------|
| `formKey` | `data.formKey`, then `params.formKey` | `form-sftp-configuration` (rtWellKnownName) or the kebab type key `sftp-configuration`. Wins over `ckTypeId`. |
| `ckTypeId` | `data.ckTypeId`, then `params.ckTypeId` | Runtime CK type id of the target type. |
| `rtId` | `params.rtId`, `data.rtId` | Absent = list; `'new'` = create; otherwise edit. |
| `canWrite` | `data.canWrite`, then `true` | Write permission; the host maps roles to it (the library knows no role names). |
| `messages` | `data.messages` | `Partial<EntityFormsMessages>`. |
| `routerNavigation` | — | Default `true`. Set `false` and handle the `navigate` output to drive navigation yourself. |

The query parameter is deliberately named `type`, not `ckTypeId`, so input binding never
overwrites the page's `ckTypeId` (the form's target type).

Navigation is always **relative** (`..`, `new`, `:rtId`, with `replaceUrl` after a create), so
the routes work under any mount point. The `navigate` output (`{ kind: 'list'|'create'|'edit', rtId?, ckTypeId? }`)
is emitted for every transition.

Two more outputs let a host that embeds the page (e.g. the Studio's Data Explorer peek) keep its
own lists current:

| Output | Payload | When |
|--------|---------|------|
| `saved` | `{ kind: 'create' \| 'update', rtId, ckTypeId }` | After a successful create or update (not for an empty change set) |
| `deleted` | `{ rtId, ckTypeId }` | After the open entity was deleted from the form, before the navigation to the list |

Breadcrumb labels set via `BreadCrumbService.updateBreadcrumbLabels`: `entityFormTitle` (the
resolved form title) and `entityName` (entity `name`, else `rtWellKnownName`, else `rtId`; the
create title on `new`).

### Singleton forms

`Singleton: true` skips the list:

1. With `SingletonWellKnownName` the entity is loaded by that well-known name.
2. Without it, the first entity of the type is used.
3. If none exists, the create form opens (with write permission) and the well-known name is
   written on first save; afterwards the page stays on the same URL in edit mode.

### Saving

`saveChanges(): Promise<boolean>` (also called by `UnsavedChangesGuard` on "Yes"):

- invalid form → all fields touched, warning, `false`;
- create → the data adapter's `save` (default: `EntityFormDataService.create`), then navigation to
  `:rtId` (replacing `new`);
- edit → only the changed attributes are sent (empty change set = "no changes", the adapter is not
  called), then the values are read again through the adapter's `load`; a failing reload does not
  undo the success (the save still returns `true`, no `saveError`), it only shows the
  `reloadAfterSaveFailed` warning, so a retry never sends the change twice;
- an adapter result with `applied: false` keeps the form open: its `fieldErrors` go under the fields,
  its `message` (else `formInvalid` / `saveError`) is shown as an error, a `vetoed` failure as a warning.
- a host `beforeSave` hook (see below) runs after validation and before the server call; a
  veto shows a warning (the hook's message or `saveVetoed`), an error shows `saveError`, and
  nothing is saved in either case.

### Before-save hook (`beforeSave`, AB#5623)

Normalise or derive values, or stop the save, right before it happens. Sync or async
(`Promise` / `Observable`, first value counts):

```ts
const normaliseContact: EntityFormBeforeSaveHook = (changeSet) => {
  for (const a of changeSet.attributes) {
    if (typeof a.value === 'string') a.value = a.value.trim();
    if (a.attributeName === 'iban' && typeof a.value === 'string') a.value = a.value.replace(/\s+/g, '').toUpperCase();
  }
  const email = changeSet.attributes.find((a) => a.attributeName === 'email');
  if (email) {
    if (typeof email.value === 'string' && email.value && !email.value.includes('@')) {
      throw new EntityFormSaveVeto(translate('CONTACT.INVALID_EMAIL'));
    }
    changeSet.attributes.push({ attributeName: 'normalizedEmail', value: String(email.value ?? '').toLowerCase() });
  }
  // returning nothing saves the (mutated) change set; return a new change set to replace it,
  // or null / false to veto silently
};
```

- Where: `mm-entity-page [beforeSave]` > route option `beforeSave` (data `entityFormBeforeSave`)
  > `ENTITY_FORM_BEFORE_SAVE`. `mm-entity-form [beforeSave]` (or the token) applies through
  `getChangeSetForSave({ rtId })` for hosts that save themselves; the form never notifies.
- The hook gets a copy of the change set plus `{ mode, ckTypeId, rtId?, form }`. Attribute names
  are camelCase; edit mode holds only the changed attributes, so derive from a source attribute
  only when it is in the change set. An edit without changes skips the hook.
- **Secrets:** nothing beyond the change set reaches the hook. A SECRET attribute appears only as
  the write value the user just typed (or in `clearSecretAttributes`), never as a stored value —
  the form never reads stored secrets. Do not log the change set.

### Data adapter (`EntityFormDataAdapter`, AB#8591)

Entity forms render, validate and build the change set; **where the values come from and where they go** is
the job of a data adapter. Without configuration nothing changes: the default `RtEntityFormDataAdapter`
reads and writes runtime entities through GraphQL (`EntityFormDataService.load` / `create` / `update`).
A host supplies its own adapter when the target is not a runtime entity (the Refinery Studio's archive
correction writes a stream-data archive row):

```ts
export interface EntityFormDataContext {
  readonly model: ResolvedEntityForm;
  readonly mode: EntityFormMode;          // 'create' | 'edit' | 'view'
  readonly rtId?: string;
  readonly ckTypeId?: string;
  readonly wellKnownName?: string;
}

export interface EntityFormSaveResult {
  readonly applied: boolean;
  readonly fieldErrors?: Readonly<Record<string, string>>;  // key = field key or attribute name
  readonly message?: string;                                 // already in the user's language
  readonly failure?: 'invalid' | 'vetoed' | 'rejected' | 'forbidden' | 'error' | 'busy';
  readonly rtId?: string;                                    // required on create (default adapter)
}

export interface EntityFormDataAdapter<TContext extends EntityFormDataContext = EntityFormDataContext> {
  load(context: TContext): Promise<EntityFormLoadResult | null>;
  save(context: TContext, changeSet: EntityFormChangeSet, values: Readonly<Record<string, unknown>>): Promise<EntityFormSaveResult>;
}
```

- **Where:** `mm-entity-form [dataAdapter]` / `mm-entity-page [dataAdapter]` > `ENTITY_FORM_DATA_ADAPTER` >
  `RtEntityFormDataAdapter`. The page loads and saves through it; list, delete and the singleton probe
  stay on runtime entities.
- **`load`** resolves the values in form shape (`state.values` keyed by field key), or `null` when the
  target does not exist.
- **`save`** gets the change set (only changed attributes in edit mode, after the before-save hook) and
  `values` — the current value of **every** field in form shape (`EntityFormComponent.getValues()`), so an
  adapter that must send a whole record (e.g. every archive column) needs no second read. Expected refusals
  resolve with `applied: false`; an unexpected failure may reject (the page then shows `saveError`).
- **Context:** extend `EntityFormDataContext` with what the target needs (a row key, a reason). The form
  passes the host's context through unchanged and only fills `model` and `mode` when absent.
- **`EntityFormComponent.save(context)`** — for hosts that render `mm-entity-form` themselves (dialogs):
  validates (invalid → `failure: 'invalid'`, adapter not called), runs the before-save hook (veto →
  `failure: 'vetoed'`), skips an edit without changes (`{ applied: true }`), refuses a second call while one
  is running (`failure: 'busy'`, so a double click never creates twice), calls `adapter.save`, shows
  `fieldErrors` under their fields and focuses the first. Each mark stays until the user edits that field
  (also on a field the user had already changed). The form never notifies; the host shows `message` and
  reacts to `failure` (e.g. locks the dialog on `forbidden`). `showSaveFieldErrors(errors)` shows marks
  from a save the host ran itself.
- **Secrets:** never log the change set or the values.

Example — an adapter that writes one archive row (shortened from the Refinery Studio):

```ts
interface ArchiveRowContext extends EntityFormDataContext {
  readonly archiveRtId: string;
  readonly row: { rtId: string; from: string; to: string };
  readonly reason: string;
}

class TimeRangeCorrectionAdapter implements EntityFormDataAdapter<ArchiveRowContext> {
  constructor(private readonly http: HttpClient, private readonly url: (archiveRtId: string) => string) {}

  async load(ctx: ArchiveRowContext): Promise<EntityFormLoadResult | null> {
    return { rtId: ctx.row.rtId, ckTypeId: ctx.model.rtCkTypeId, state: { values: rowValuesOf(ctx), secretPresence: {}, associations: {} } };
  }

  async save(ctx: ArchiveRowContext, changeSet: EntityFormChangeSet, values: Readonly<Record<string, unknown>>): Promise<EntityFormSaveResult> {
    const point = { ...ctx.row, attributes: toWire(values, changeSet), origin: 'manual', reason: ctx.reason };
    try {
      const result = await firstValueFrom(this.http.post<{ stored: number; skipped: number }>(this.url(ctx.archiveRtId), [point]));
      return result.skipped > 0
        ? { applied: false, failure: 'rejected', fieldErrors: marksForChanged(changeSet, 'Not saved') }
        : { applied: true };
    } catch (e) {
      return (e as { status?: number }).status === 403
        ? { applied: false, failure: 'forbidden', message: 'You may not correct archive values.' }
        : { applied: false, failure: 'error', message: 'The correction could not be sent.' };
    }
  }
}
```

```html
<mm-entity-form #form mode="edit" [model]="model" [state]="state" [dataAdapter]="adapter" />
```

```ts
const result = await this.form.save({ archiveRtId, row, reason } as Partial<ArchiveRowContext>);
```

Another target (e.g. a raw archive with a different endpoint) is a second adapter; the form and the
dialog stay the same.

### Embedding without routes

```html
<mm-entity-list [model]="model" [canWrite]="canWrite" (openRequested)="open($event)" (createRequested)="create($event)" />
<mm-entity-form [model]="model" mode="edit" [state]="state" (dirtyChange)="dirty = $event" />
```

Resolve `model` with `EntityFormService.resolve(rtCkTypeId)` / `resolveByFormKey(key)` and the
state with `EntityFormDataService.load(model, { rtId })`.

## Settings overview (catalog)

`entityFormCatalog(await formService.getForms())` returns one entry per target type whose
**effective** form (tenant form before seeded, then higher `Priority`) has a `Category`:
`key`, `category` (lower case), `title` (form `Name`, else the humanized type name),
`description`, `icon`, `targetCkTypeId`, `includeDerivedTypes`, `singleton`.
`form-default` has no category and never appears. A tenant form replaces the delivered entry
(and can move it to another category, or hide it by leaving `Category` empty).

`entityFormKey(form)` is the URL key: the well-known name without `form-`
(`form-email-sender-configuration` → `email-sender-configuration`), otherwise the kebab type
name. The catalog prefers a delivered `form-*` name of the type, so URLs survive a tenant
override. `resolveByFormKey` accepts both forms.

`EntityFormDataService.count(ckTypeId, includeDerivedTypes?)` counts entities without reading
attributes (`attributeNames: []`); without `includeDerivedTypes` only the exact type is counted.

## Fallback forms (`ENTITY_FORM_FALLBACK_FORMS` / `provideEntityFormFallbacks`)

A host can ship built-in copies of delivered forms, for example while a new version of the
seeding blueprint has not been rolled out yet (AB#5524). Two ways to provide them:

```ts
// root (pulls the entry point into the initial bundle):
providers: [{ provide: ENTITY_FORM_FALLBACK_FORMS, useValue: MY_FALLBACK_FORMS }]
// or on every lazy route that renders entity forms (registers them in the root service, one cache):
{ path: 'settings', providers: [provideEntityFormFallbacks(MY_FALLBACK_FORMS)], loadChildren: … }
```

- `EntityFormService.getForms()` appends a fallback **only where the normal resolution would end
  at the chain end** — no form at all, or `form-default` (a form on `System/Entity`). A tenant or
  seeded form for the exact type, or for an ancestor with `IncludeDerivedTypes`, always wins
  (`selectFallbackForms`). Fallbacks for types the tenant does not have (no CK metadata) are
  dropped. The first fallback per type wins. The result feeds `resolve`, `resolveByFormKey` and
  `entityFormCatalog` unchanged.
- Fallbacks are also used when the forms cannot be loaded (no System.UI ≥ 2.8.0, query error).
- `registerFallbackForms(forms)` (behind `provideEntityFormFallbacks`) is idempotent per array and
  drops the cached forms and resolutions once.
- They count as delivered forms (`isTenantForm` is forced to `false`, `source: 'seeded'`). Use the
  delivered `rtWellKnownName` (`form-<kebab-type>`) so URL keys do not change when the seeded form
  arrives, and leave `rtId` empty.
- A tenant form for the type without `Category` hides the entry, exactly like it hides a seeded one.

This is the per-type counterpart of the built-in `form-default` safety net; the host is
responsible for keeping its copies in step with the seed.

## Archive correction forms (category `ArchiveCorrection`, AB#8591)

A host that lets users correct a stored value of a stream-data archive (Refinery Studio: archive
data view, "Correct value") renders the editable data columns of the archive row with
`<mm-entity-form mode="edit">` and saves through its own data adapter (see "Data adapter" above). The form for that dialog is a normal `System.UI/EntityForm`
with a reserved category:

| Property | Value |
|----------|-------|
| `TargetCkTypeId` | The archive's target CK type, unversioned (`<Model>/Meter`), so CK metadata, editors and enum options resolve as usual |
| `Category` | `ArchiveCorrection` (reserved; any casing) |
| `RtWellKnownName` | `archive-correction-{archiveKey}` (lower case), or that name followed by `-` and a suffix (`archive-correction-meter-consumption-custom`). `{archiveKey}` is the archive's `rtWellKnownName`, or its rtId when it has none |
| `Fields` | `AttributePath` = an archive column path (`Value`, `Amount.Value`); label, help, editor, min/max and required as for any form |

Rules:

- **Never a type form.** `pickEntityForm` (and so `resolveEntityForm` / `EntityFormService.resolve`),
  `entityFormCatalog`, `entityFormTypeTitles` and `resolveByFormKey` ignore forms with this
  category. A seeded correction form therefore never becomes the entity page form of its target type,
  never shows up in the settings overview and never renames the type.
- **Resolution** for one archive: `pickArchiveCorrectionForm(type, archiveKey, forms)` takes the forms
  of `EntityFormService.getForms()` with category `ArchiveCorrection`, target = the archive's target
  type and a matching well-known name, and orders them like `pickEntityForm`: tenant forms before
  blueprint-seeded forms, then higher `Priority`, then name. It returns `null` when there is none; the
  host then generates a form in memory from the archive's columns (one field per column,
  `GenerateRemainingFields: false`). The general form of the target type is never used: it describes
  the entity (a meter's name and serial), not the measured row.
- `resolveEntityFormDefinition(type, form, source, { records })` resolves the picked (or generated)
  definition with the same field rules as `resolveEntityForm`; `source: null` marks a generated form
  (`source: 'builtIn'`, no `formRtId`). The host keeps only the fields of archive data columns.
- **Dotted column paths.** Archive columns are often paths into a record of the target type
  (`Amount.Value`), and the resolver skips dotted attribute paths. The Refinery Studio therefore
  resolves the form against a *column type*: the target type reduced to one flat attribute per archive
  column (`Amount.Value` → `amount__value`) carrying the CK metadata of that column (value type, enum
  options, read through the record). Form fields still name the column path (`Amount.Value`); the host
  maps them. See `archive-correction-form.service.ts` in the Studio.
- A tenant overrides a seeded correction form by creating its own form for the same archive, e.g.
  `archive-correction-{archiveKey}-custom` (tenant forms win).

**Shipping a correction form with a blueprint.** Put a `System.UI/EntityForm` entity into the
blueprint's seed data next to the archive. The archive in the same blueprint needs a well-known name,
because the form's name refers to it. Example for an archive `meter-consumption` on
`<Model>/Meter` with the columns `Value` and `Quality`:

```yaml
entities:
  - rtId: '<fixed 24-hex rtId>'
    ckTypeId: System.UI/EntityForm
    rtWellKnownName: archive-correction-meter-consumption
    attributes:
      - { id: System/Name, value: "Correct meter consumption" }
      - { id: System.UI/EntityForm.TargetCkTypeId, value: "<Model>/Meter" }
      - { id: System.UI/EntityForm.Category, value: "ArchiveCorrection" }
      - { id: System.UI/EntityForm.IncludeDerivedTypes, value: false }
      - { id: System.UI/EntityForm.Priority, value: 0 }
      - { id: System.UI/EntityForm.GenerateRemainingFields, value: false }
      - id: System.UI/EntityForm.Fields
        value:
        - ckRecordId: System.UI/EntityFormField
          attributes:
          - { id: System.UI/EntityFormField.AttributePath, value: "Value" }
          - { id: System.UI/EntityFormField.Label, value: "Consumption (kWh)" }
          - { id: System.UI/EntityFormField.Required, value: true }
          - { id: System.UI/EntityFormField.Min, value: 0 }
        - ckRecordId: System.UI/EntityFormField
          attributes:
          - { id: System.UI/EntityFormField.AttributePath, value: "Quality" }
```

The blueprint depends on `System.UI` ≥ 2.8.0 (the `EntityForm` type). Fields whose path is not a data
column of the archive are dropped by the host; the row key (window or timestamp), the origin and the
manual audit columns are never fields, and the correction reason is entered outside the form.

## Cross-field validation and field marks (AB#7422)

Per-field rules (`required`, `min`, `max`, `pattern`) cannot express a rule over several fields such as
"request must not exceed limit". A host registers a validator for the CK types it knows; the library has
no domain knowledge:

```ts
const requestWithinLimit: EntityFormCrossFieldValidator = {
  ckTypeIds: ['System.UI/BaseType'],            // concrete type or any ancestor, case-insensitive
  validate: ({ values }) => Number(values['request']) > Number(values['limit'])
    ? { request: 'Request exceeds limit', limit: 'Request exceeds limit' }   // field key or attribute name, any casing
    : null,
};
// route / root:    providers: [provideEntityFormCrossFieldValidators(requestWithinLimit)]
// or per form:     <mm-entity-form [crossFieldValidators]="[requestWithinLimit]" ...>
```

- `values` holds the current values of the **enabled** fields (hidden by `VisibleWhen`, read-only and `view`
  mode fields are absent), keyed by field key = camelCase attribute name. The validator is re-run on every value
  change and when the form is built, so a stored invalid combination is marked on open.
- Each named field becomes invalid (`control.errors.crossField`), its message is shown under the field **at once**
  (also on a field the user has not touched, e.g. the partner field), and `isValid()` is `false` until the validator
  answers `null` or `{}`. A host message replaces the generic text of the field's own rules (min, max, pattern, ...) so a validator
  can word the format error itself; `required` still comes first. The first message per field wins when several validators answer.
- A form matches by `ResolvedEntityForm.rtCkTypeId` and `ckTypeAncestors` (new, from the CK metadata), so a rule on a
  base type also covers derived types and tenant forms of derived types.
- A throwing validator is logged and ignored; it never blocks the form.

**`fieldErrors` input** (`mm-entity-form`): `Record<fieldKeyOrAttributeName, text>` marks a field with a host text, for
example the field named by the last failed deployment. A mark is informational: it does not affect validity or
saving and disappears as soon as the user edits that field.

**Field hints** (`fieldHints` input, AB#7423): `(context) => Record<fieldKeyOrAttributeName, { text, actionLabel?, actionId? }>`,
called with the current values (same context as a cross-field validator) on every change. The hint is shown under the field
(warning colour, role `note`, linked with `aria-describedby`); with `actionLabel` it carries one link that emits
`fieldHintAction` `{ key, actionId }` — the host decides what it does (e.g. `focusField('valuesYaml')`, which focuses a
field by key or attribute name and expands its collapsed section). Hints are informational: no validity, no change set.

**Accessibility**: the error text (else the help text) of a field is linked to its input with `aria-describedby`
(`mm-ef-error-<key>` / `mm-ef-help-<key>`), an invalid input gets `aria-invalid="true"`, and `markAllAsTouched()` moves
the focus to the first invalid field (expanding a collapsed section; `focusFirstInvalid()` does the same on its own).

## Action confirmation (`ENTITY_FORM_ACTION_CONFIRMATION`)

Optional `(request: { action: 'delete', ckTypeId, count, description }) => Promise<boolean>`,
asked by `mm-entity-list` and `mm-entity-page` **before** their own danger confirmation; `false` (or a
throwing hook) cancels. The Refinery Studio maps it to its production-mode confirmation.

## Delete confirmation (`ENTITY_FORM_DANGER_CONFIRMATION`, AB#5579)

Deletes ask `ConfirmationService.showDangerConfirm` (shared-ui action guideline): the title names the
entity ("Delete Primary?") or the count ("Delete 3 entities?"), the confirming button says
"Delete entity" / "Delete entities", Cancel keeps the initial focus. Texts: the optional
`confirmDelete*` keys of `EntityFormsMessages` (the former `confirmDeleteTitle` / `confirmDeleteMessage` /
`confirmDeleteManyMessage` are no longer shown). A host that adds environment knowledge provides
`ENTITY_FORM_DANGER_CONFIRMATION: (options: DangerConfirmationOptions, request) => Promise<boolean>`
instead of the built-in dialog — e.g. the Studio's `DangerConfirmService.confirm` (production = type the
name); it then no longer needs the production check in `ENTITY_FORM_ACTION_CONFIRMATION`.

## `<mm-entity-list>`

- Inputs: `model` (required), `canWrite = true`, `messages`, `listStateKey`.
- Outputs: `createRequested { ckTypeId }`, `openRequested { rtId, ckTypeId }`, `deleted { rtId, ckTypeId }[]`.
- Rows are flattened (`rtId`, `ckTypeId`, `rtWellKnownName`, `rtDisplayName`,
  `rtCreationDateTime`, `rtChangedDateTime`, `<attributeName>: value`), so a column `field`
  equals the GraphQL attribute path and server-side sort / filter / search work.
- Derived types are listed when the form has `IncludeDerivedTypes` or the type is abstract;
  otherwise a `ckTypeId EQUALS` field filter restricts the list to the exact type
  (`runtimeEntities(ckId)` returns derived types by default).
- Column display: `chip` → badge, `date` → localized date, `mono` → monospace cell, else text.
  Cells are formatted by the CK value type of the attribute like the reference display (AB#5547):
  ENUM → the enum value's name (the API returns the key, e.g. `0`), BOOLEAN → yes / no
  (`toggleOn` / `toggleOff` messages); a `chip` column maps the keys via `badgeMapping`.
- Context menu: **Copy ID** (RtId / CkTypeId / RtCkTypeId / RtEntityId), then — only with
  `canWrite && CanDelete` — Delete with a confirmation. Toolbar "New" only with
  `canWrite && CanCreate`.
- **Abstract types** (`createRequiresSubtype`): "New" opens `CkTypeSelectorDialogService`
  restricted to concrete subtypes (`derivedFromRtCkTypeId`, `allowAbstract: false`);
  cancelling emits nothing.

## Host extensions (AB#5623)

All optional; without them the components behave as before.

| Need | API |
|---|---|
| Save / Cancel below the form | `mm-entity-page [actionBarPosition]="'bottom'"` (route option `actionBarPosition`, data `entityPageActionBarPosition`) |
| Extra page actions (Export, Prefill, ...) | `<ng-template mmEntityPageActions let-ctx>` inside `mm-entity-page` — rendered in the list header and in the form's action bar; `ctx` = `EntityPageActionsContext` (`view`, `mode`, `rtId`, `ckTypeId`, `model`, `saving`, `page`) |
| Extra list actions | `mm-entity-list` `toolbarActions` / `rowActions` (icon buttons) / `rowMenuActions` (context menu); on the page `listToolbarActions` / `listRowActions` / `listRowMenuActions`. Plain `CommandItem`s; `onClick` gets the row as `e.data` |
| Default list order | `listDefaultSort` in a host fallback form, or `defaultSort` on list / page (route option `defaultSort`). A user sort (also a remembered one) wins; the header shows no marker for the default order |
| Translated labels / enum texts | `ENTITY_FORM_LABEL_RESOLVER` or the `labelResolver` input: `(request) => string \| null`; `request.kind` = `field`, `help`, `placeholder`, `section`, `sectionDescription`, `formTitle`, `formDescription`, `listColumn`, `recordColumn`, `enumOption`. Read a signal (language) inside to re-render on change; controls are not rebuilt. Not provided = the language-aware default for the seeded forms and the System CK attribute and enum labels, see [Seeded form texts](#seeded-form-texts-ende) and [System CK labels](#system-ck-labels-attribute-names-and-enum-values-ab6168) |
| Fixed texts incl. Copy ID | `messages` (`copyId`, `copyIdTooltip`, `copiedId`, `copyFailed`, ...); `mm-entity-id-info` has `buttonText` / `tooltip` / `copiedMessage` / `copyFailedMessage` |
| Prefill a create form | `mm-entity-form [initialValues]` / `mm-entity-page [initialValues]` (object or `({ ckTypeId }) => values`; route option `initialValues`), or `entityFormPrefillState(values)` as `state` |
| Normalise / veto before saving | `beforeSave` on `mm-entity-page` / `mm-entity-form`, route option `beforeSave`, or `ENTITY_FORM_BEFORE_SAVE` — see [Before-save hook](#before-save-hook-beforesave-ab5623) |
| Set values from a host action | `EntityFormComponent.patchValues(values)` / `EntityPageComponent.patchFormValues(values)` — values count as edits (dirty, saved); secrets and read-only fields are skipped |
| Placeholder values of legacy STRING secrets | `ENTITY_FORM_SECRET_PLACEHOLDER_VALUES` (exact values that read "Not set"). SECRET-typed attributes (AB#5528) need nothing: their state comes from the server |
| Create / edit in a dialog over the list | `mm-entity-page [editMode]="'dialog'"` (route option `editMode`, data `entityPageEditMode`) — see [Dialog mode](#dialog-mode-editmode-dialog-ab5623) |
| CSS classes per list row (e.g. disabled rows) | `mm-entity-list [rowClass]` / `mm-entity-page [listRowClass]` (route option `rowClass`, data `entityListRowClass`) or `ENTITY_LIST_ROW_CLASS`: `(row) => string \| string[] \| Record<string, boolean> \| null`. Classes land on the grid's `<tr>`: style them globally (or `::ng-deep`) |
| Human row label (row action names, dialog / page title, delete confirmations) | `mm-entity-list [rowLabelField]` / `mm-entity-page [listRowLabelField]` (route option `rowLabelField`, data `entityListRowLabelField`); dotted paths allowed. Absent = `name`, well-known name, display name, rtId (AB#5623) |
| Boolean columns as icons | `mm-entity-list [booleanDisplay]="'icon'"` / `mm-entity-page [listBooleanDisplay]` (route option `booleanDisplay`, data `entityListBooleanDisplay`) for every plain BOOLEAN column, or `display: icon` on one list column of the form — check / x icon named "<column>: Yes\|No" (`messages.toggleOn` / `toggleOff`), boolean row filter (AB#5623) |
| Placeholder values of NON-secret config fields | `ENTITY_FORM_UNSET_PLACEHOLDER_VALUES` — see [Unset placeholders](#unset-placeholders-entity_form_unset_placeholder_values-ab5623) |

### Seeded form texts (en/de)

The forms platform-services seeds into every tenant (`form-default` and the connection, AI, tenant
and runtime-object forms of the `System.UI.EntityForms` blueprint) follow the host language without
a change to the seed:

- `DEFAULT_ENTITY_FORM_SEED_LABELS` holds their English texts, keyed by
  `entityFormSeedLabelId(request)`: `<form well-known name>.formTitle`, `<…>.formDescription`, else
  `<form well-known name>.<kind>.<key in lower case>` (`kind` as in the label resolver; the generated
  section is `section.__generated`). `i18n/en.json` mirrors it under
  `MM.OCTO_UI.ENTITY_FORM_LABELS.<id>`, `i18n/de.json` translates it (spec
  `entity-form-seed-labels.spec.ts`). It is generated from the seed: when the seed changes, change
  the table, `en.json` and `de.json` together.
- `ENTITY_FORM_LABEL_RESOLVER` has a default (`providedIn: 'root'`,
  `injectDefaultEntityFormLabelResolver()`): it translates a text through `MM_TRANSLATE` only while
  the text shown is still exactly the seeded English text. A tenant that edited a seeded form, a
  tenant form of its own and the humanized title of a derived type keep their wording; enum options
  and record columns are left to the CK labels step of the chain (next section). A list column without a seeded title of its own is
  translated like the field of the same key while it shows that field's seeded text. A host without `MM_TRANSLATE` sees the English texts
  unchanged. A host key `MM.OCTO_UI.ENTITY_FORM_LABELS.<id>` in the host's own file wins over the
  package file.
- A host resolver (token or `labelResolver` input) replaces the default; fall back to it with
  `const seeded = injectDefaultEntityFormLabelResolver(); return (r) => mine(r) ?? seeded(r);`.
- The built-in copy of `form-default` (`BUILT_IN_DEFAULT_FORM`) reads its texts from the same table,
  so it is translated like the seeded entity.
- The library's own default labels — the system properties (`rtWellKnownName`,
  `rtCreationDateTime`, `rtChangedDateTime`), the derived `name` list column and the generated
  section "Further attributes" — come from `EntityFormsMessages` (`columnWellKnownName`,
  `columnCreated`, `columnChanged`, `columnName`, `furtherAttributes`): the resolved model carries
  the English default, and `localizeEntityForm(model, resolver, messages)` /
  `localizeEntityListColumns(model, resolver, messages)` show the current message (host language or
  `messages` override) while the text is still that default. A label of the form definition stays.

### System CK labels (attribute names and enum values, AB#6168)

Attribute names and enum values of the System CK models (`System`, `System.UI`,
`System.Communication`, `System.Identity`, `System.Reporting`, `System.Bot`) show labels in the host
language. Identifiers never change: queries, filters, change sets and stored values keep
`deploymentState` / `DEPLOYED`; only the text a person reads changes. **CK descriptions are not
translated: they stay English.**

The chain for one label (`createCkLabels(t, source)`, `injectCkLabels()`):

1. `CK_DISPLAY_NAME_SOURCE` (optional token, not provided today) — the extension point for a display
   name that comes with the CK model itself (a later CK YAML `displayName`); it wins over the map.
2. The translation map in `octo-ui/i18n/en.json` + `de.json`, read through `MM_TRANSLATE` in the
   current language:
   - attributes: `MM.OCTO_UI.CK_ATTR.<model id, dots as _>.<camelCase attribute name>`
     (`MM.OCTO_UI.CK_ATTR.System_Communication.deploymentState`). One entry per name **per model**
     (inherited attributes included), so a type's model alone selects the label; the same name in two
     models may read differently;
   - enum values: `MM.OCTO_UI.CK_ENUM.<model id, dots as _>.<EnumName>.<VALUE>`
     (`MM.OCTO_UI.CK_ENUM.System_Communication.DeploymentState.DEPLOYED`), keyed by the model that
     defines the enum, values in the GraphQL form (`ResolveFailed` and `Resolve-failed` are looked up
     as `RESOLVE_FAILED`). For a type + attribute request the generated index
     `CK_LABEL_ENUM_ATTRIBUTES` names the enum.
3. The humanized identifier (`humanizeCkIdentifier`, the entity forms' `humanize`): customer and
   unknown CK models, names the map does not hold, and the English text of every entry
   (`en.json` holds exactly the humanized name, so English output is unchanged). Never the raw
   constant, never an error; a throwing display-name source is ignored. The value resolver of
   MeshBoard tables and charts (`createCkValueLabelResolver`) humanizes only values of an `ENUM`
   column; a value without that value type (pie categories) gets an exact System enum label or keeps
   its text, so customer values such as `OK` are never rewritten.

Everything reads the language signal, so `computed`s and templates relabel on a switch.

**Inherited System attributes of customer types (AB#6082 M7).** A customer type that derives from a System type
(`System/Entity`, `System.Communication/Adapter`, …) inherits System attributes such as `name` or
`communicationState`. For a type of an unlabelled model, step 2 looks such an attribute up under the model that
**declares** it — the model of its CK attribute id (`System.Communication-4.28.0/CommunicationState` →
`System.Communication`) — so it shows the System label; ENUM attributes find their System enum the same way
(`CkLabels.enumIdOfAttribute`, used by `createCkValueLabelResolver` for table cells, pie categories and
`kind: 'columnTitle'`). Attributes the customer model declares itself keep their humanized name, also when a System
model has an attribute of the same name. The declaring model comes from `CK_ATTRIBUTE_ORIGIN_SOURCE` (a root token,
`createCkLabels(t, source, origins)`): by default the type's attributes from `EntityFormService.getCkType` (the
query the entity forms use, cached per tenant), loaded once per tenant and type in a microtask. The cache is keyed by
the tenant of `TENANT_ID_PROVIDER` (read again after every navigation) as well as the type, because a tenant may hold
a newer System model; a tenant switch never reuses another tenant's answer. A load is stored under the tenant it
really read (AB#6082 M8): a loader may return `{ tenant, entries }` (`CkAttributeOriginLoadResult`), and the default
source reads `TENANT_ID_PROVIDER` before and after `getCkType`, discards the result when the tenant changed during the
load and follows the provider when the navigation refresh lags behind. A failed load is not cached: the labels
stay humanized and the next lookup after 10 s (`retryAfterMs`) loads the type again. The source is a signal, so
labels switch from the humanized name to the System label when the metadata arrives. Without an Apollo client
(unit tests) the token is `null` and nothing is loaded; provide `null` to switch the lookup off. The metadata is
requested only for a name some System model labels. `CkAttributeInfo.ckAttributeId` carries the CK attribute id.

**Runtime meta fields (AB#6082 M8).** `rtCreationDateTime`, `rtChangedDateTime`, `rtWellKnownName`, `rtCreatedBy`
and `rtVersion` are no CK attributes, so no `CK_ATTR` entry exists. Step 2 ends with their own labels
`MM.OCTO_UI.CK_META.<name>` (`CK_RUNTIME_META_FIELDS`, `ckRuntimeMetaLabelKey`), for every type and without a type
(MeshBoard columns, query builder): "Erstellt am" / "Created at" and so on. Other `rt*` names stay humanized.
English CK labels are the humanized identifiers except `EN_ATTRIBUTE_OVERRIDES` of `scripts/ck-labels`
(the System blueprint attributes: "Blueprint source", "Blueprint locked", "Blueprint applied at").

**Records (AB#6082 M7).** `mm-entity-form-records-field` (derived grid columns, enum cells) and its row dialog
(field labels, enum drop-down) use the same labels, looked up under the record's model (`ckRecordId`): System record
attributes in the current language, enum options as labels (other models: humanized, never the raw constant) with the
CK value name as `title` of the option and of the cell. English labels of the records editor stay as before (the
map's English text counts as "no translation"); enum options and cells show the humanized name instead of the raw
constant in English too. A language switch relabels the dialog without rebuilding its controls. A form-defined record
column (`recordColumn` label request) carries `ckRecordId` and is labelled by the record's model first.

Where it is used:

- **Entity forms** — the default `ENTITY_FORM_LABEL_RESOLVER` is the seeded-text resolver followed
  by `createCkEntityFormLabelResolver(labels)` (`createDefaultEntityFormLabelChain`): a field, list
  column or record column whose text is still the humanized attribute name shows the attribute
  label; an enum option whose text is still the CK value name shows its label (other models: the
  humanized name, e.g. `NOT_PAID` → "Not paid"). Labels of a form definition stay. A relabelled
  enum option keeps the CK value name in `value` (`{ key, name, value }`), which name matching
  (`visibleWhen`, list chips, reference display) also accepts. Tooltips: the field label shows the
  attribute name, an enum option in the drop-down its CK value name. List column headers have no
  tooltip yet (the shared-ui `TableColumn` has no header tooltip).
- **MeshBoard / grids** — `injectCkValueLabelResolver()` returns a resolver in the shape of
  MeshBoard's `MeshBoardLabelRequest` (`{ ckTypeId?, attribute, value, valueType?, defaultText }`):
  a System CK enum value shows its label; without a type, an attribute name that only one System
  enum uses still finds it (`uniqueCkEnumIdOfAttribute`); another `ENUM` value its humanized name;
  any other value `null` (the caller's text). A table header request (`kind: 'columnTitle'`, AB#6168) gets the
  translated attribute label of the field (with a type from its model; without one the label all System models with
  that attribute agree on), `null` for paths, customer attributes and untranslated names. Host wiring:
  `{ provide: MESHBOARD_LABEL_RESOLVER, useFactory: injectCkValueLabelResolver }`.
- **Hosts** (Studio explorer, query builder): `injectCkLabels()` gives
  `attribute(ckTypeId, name)`, `enumValue(ckTypeId, attribute, value, ckEnumId?)`, `label(request)`
  and `translated(request)` (no humanized fallback, `null` when the map has no entry).

**Regenerating the map.** The block is generated from the System CK YAML (types, records and
interfaces with their inherited attributes; enums) by a small Node script that writes the
`CK_ATTR` / `CK_ENUM` block of `en.json` / `de.json` as one contiguous block at the end of
`MM.OCTO_UI` (sorted keys, the rest of the file untouched) and `ck-labels/ck-labels.generated.ts`.
German texts follow the Studio glossary (`docs/i18n-glossary.md` of the Refinery Studio). When a
System CK model gains attributes or enum values, regenerate both files together; `ck-labels.spec.ts`
checks en/de parity, the German text of every entry, that English equals the humanized name, and
that every enum the index names exists in the map. Change a label only in
`scripts/ck-labels/de-attributes.mjs` and regenerate, never in the JSON by hand: `npm run check:ck-labels` (part of
`npm run lint`) fails when the committed files differ from the generator output (`scripts/ck-labels/README.md`).

### Dialog mode (`editMode: 'dialog'`, AB#5623)

"New", row click and Edit / View open the form in a Kendo dialog over the list; the URL does not
change and no `navigate` events are emitted.

- Same form behaviour as the page: `beforeSave`, `initialValues`, `labelResolver`, secrets,
  `patchFormValues`, the record row dialog. Host page actions (`mmEntityPageActions`) render in the
  dialog with `ctx.view === 'form'`.
- Bottom bar (`kendo-dialog-actions`, right-aligned like the record row dialog): page actions,
  Cancel (Close when read-only), Delete (edit, with permission), Save (primary, right-most).
- Cancel, the title-bar close button and Escape ask before discarding unsaved changes
  (`unsavedChangesTitle` / `unsavedChangesMessage` / `discardChanges` / `keepEditing`). A route
  change while the dialog has changes goes through `UnsavedChangesGuard` (save / discard / stay).
- After a successful save (also "no changes") or delete the dialog closes; after a write the list
  reloads (`saved` / `deleted` are emitted as on the page). Focus returns to the element that opened
  the dialog (the list when that element is gone).
- A load error or a missing entity shows an error notification; the list stays.
- The `new` / `:rtId` routes keep working as pages (deep links); singleton forms always use the page.

### Unset placeholders (`ENTITY_FORM_UNSET_PLACEHOLDER_VALUES`, AB#5623)

Seeded placeholder values of non-secret configuration attributes (e.g. `TODO_SET_AZURE_TENANT_ID`)
read as "not configured":

```ts
providers: [{
  provide: ENTITY_FORM_UNSET_PLACEHOLDER_VALUES,
  // a plain list applies to every attribute; or per attribute (any casing) and/or global:
  useValue: { attributes: { azureTenantId: ['TODO_SET_AZURE_TENANT_ID'], clientId: ['TODO_SET_CLIENT_ID'] } },
}]
```

- Exact, case-sensitive match on string values.
- List: the cell shows `messages.notConfigured` ("Not configured"; text, mono and chip columns).
- Form: the field starts empty with `notConfigured` as placeholder hint; the value counts as unset
  (a required field is invalid, `VisibleWhen` sees no value).
- Save: the form never writes a placeholder back. Untouched = not in the change set (the stored
  placeholder stays and keeps reading "not configured"); a typed value replaces it; emptying the
  field again is "no change". To remove the placeholder from the store, write `null` yourself
  (e.g. in `beforeSave`). In create mode a placeholder default / prefill is left out of the create.
- Never applies to secrets (SECRET decision AB#5528: secret placeholders are dropped; secrets use
  `secretIsSet`): fields with `secret` (value type `SECRET`, CK metadata, credential-name rule, form
  decision) and attributes in `secretFields` are skipped even when listed. Legacy STRING secrets
  keep using `ENTITY_FORM_SECRET_PLACEHOLDER_VALUES`.

## Secrets (write-only)

Secret values never reach the browser (AB#5522 D5, AB#5542, AB#5544 item 4, decisions 2026-10-06).

**Which fields are secret**

- The **SECRET value type** (AB#5528) is always secret and maps automatically to a write-only
  field — no form definition needed; `Secret: false` is ignored with a warning. Compatible
  editors: `password` (default) and `multiline` (PEM keys, `EntityFormField.Editor: multiline`);
  any other editor falls back to `password` with a warning.
- Fallback for attributes that are not SECRET yet (older models): the form says `Secret: true`,
  **or its editor is `password`** (always write-only), or the CK attribute carries the metadata
  `secret=true`, or a textual attribute has a credential-like name (shared rule
  `isSecretAttributeCandidate` of `@meshmakers/octo-services`).

**Reading**

- Value reads, the list and the reference picker use documents whose `$attributeNames` is
  declared `[String]!` and always pass explicit names. Never add a document that selects
  `attributes` without that argument — **omitting it makes the server return every attribute,
  secrets included.**
- SECRET fields (`ResolvedEntityForm.secretStateFields`) are part of that list: the server
  returns `value: null` plus `secretIsSet`, giving `EntityFormValueState.secretStates`
  (`isSet`, `keyMissing`, `setAt`) from `secretIsSet` / `secretKeyMissing` / `secretSetAt`
  (selected since the SECRET round-2 schema).
- Fallback secrets are never listed; whether they are set is read with an `IS_NOT_NULL` field
  filter — plus `NOT_EQUALS ""` for STRING secrets — and `totalCount`. (Never use that probe on a
  SECRET: the server refuses every filter but `IS_NULL` / `IS_NOT_NULL` there.)

**UI** (field shell badge + `mm-entity-form-secret-editor`)

- Badge next to the label, visible to read-only users too (Q15): **Set · set at …** (or **Set**
  for legacy values without a timestamp), **Not set**, **Key missing — re-enter** (a value is
  stored but its key is not in this environment's key ring; it reads as not set for consumers but
  counts as present for "required"), **Will be cleared** (staged clear). Create mode shows
  "Secret".
- The input is never prefilled; placeholder "Leave empty to keep" when a value is stored.
  Read-only users get no input, no "Show" and no "Clear".
- **Show** reveals only the value typed in this session, never a stored one; it is disabled while
  the input is empty (Q10).
- **Multiline** (PEM keys): the text area renders its text transparent until **Show** (caret,
  selection and placeholder stay visible) and a status line reports only the number of lines
  entered. This works in every browser — Firefox has no reliable `-webkit-text-security`, and a
  password input would drop the PEM line breaks.
- **Clear** (optional SECRET fields with a stored value, edit mode, write access) is staged and
  sent on Save as `clearSecretAttributes` (Q8). Clear and a new value are mutually exclusive:
  Clear is disabled while a value is typed; a staged clear replaces the input by a note with
  **Undo**. Required secrets cannot be cleared; fallback secrets cannot be cleared either (the
  server accepts `clearSecretAttributes` only for SECRET attributes).
- **No key ring** (Q17): when the host provides `ENTITY_FORM_SECRET_KEY_RING_CONFIGURED`
  (a `Signal<boolean | null | undefined>`) and it is `false`, secret inputs are disabled with a
  hint. Only **SECRET-typed** fields (and SECRET record members) are gated — fallback secrets
  (name rule / metadata) are plain values server-side and stay writable. Without a provider (or
  while the signal is `null` / `undefined`) secrets are writable.
  The signal may change after the form was built (status loaded asynchronously): the controls
  follow it. In **create** mode a visible, required secret that cannot be entered blocks the form:
  the field stays required (marker + hint), `isValid()` is `false` and the public signal
  `saveBlockedReason()` names the fields — `mm-entity-page` disables Save with that text as
  tooltip and the form shows it as a notice; other hosts should do the same. Edit mode is not
  blocked (the server enforces required secrets only on create). The Studio provides the token
  app-wide from the bot status endpoint `GET {tenantId}/v1/secrets/status`
  (`SecretEnvironmentStatusService`, fail-open).

**Writing**

- An empty secret is left out of the change set (unchanged). A required secret is required
  only on create or while it is not present (set or key missing).
- Secret list columns are dropped. The update mutation selects no attributes (no echo).
- Record members of value type SECRET: the generic read returns `value: null` + `secretIsSet` per
  member; the form keeps that state (never a value). The records grid and the row editor show the
  shared status badge (**Set** / **Not set** / **Key missing — re-enter**); the row editor offers
  an empty password input (read-only users: badge only). A typed value replaces the member
  (grid: "New value (unsaved)"); an empty input keeps it — on save the member is **omitted** and
  the server carries the stored value over from the element with the same record key (handover
  §2). Changing an element's record key therefore drops its stored secret. A state object is
  never sent back. Without a key ring the member input is disabled with the hint (badge stays).
- The CK description of `EntityFormField.Secret` says "masked … revealed on demand"; the concept
  (§5.8, write-only) wins.

## Editors (MVP)

| Editor | Implementation |
|--------|----------------|
| text, multiline, email, url, password, number, toggle, enum, datetime | Kendo inputs; email / url validators by editor; `Min`/`Max` on numbers, `Pattern` on text |
| chips | Array editor for `STRING_ARRAY` / `INT_ARRAY` |
| cron | shared-ui `mm-cron-builder` |
| **json / yaml** | Monospace `kendo-textarea` (no Monaco / YAML library in the workspace). `json` validates with `JSON.parse`, `yaml` is not validated. Both are stored as STRING. The Studio can swap in Monaco later via `CustomComponent`. |
| **reference** | shared-ui `mm-entity-select-input` (typeahead plus its **grid dialog**, multi-select for `N` roles) on a secret-safe data source that selects only the target's non-secret `name` attribute (literal `attributeNames: ["name"]`). Labels (picker and current value): a real `rtDisplayName` > `name` > `rtWellKnownName` > the synthetic `<type>@<rtId>` (so a pool shows "Default Cloud", not its well-known name `CommunicationPool`). Deviates from concept §5.4, which names `mm-entity-selector-dialog` — that one is a perspective tree picker without type filter or multi-select, and configuration types are not in a tree. A form field's `referenceDisplayAttributes` (CK `EntityFormField.ReferenceDisplayAttributes`, System.UI ≥ 2.9.0, read through the generic EntityForm query — no typed schema field, so older models simply lack it; host fallback forms may set it too; e.g. `['repositoryUrl', 'channel']`): the picker then reads exactly those non-secret target attributes with `entityFormGetReferenceOptionsWithAttributes` (explicit `[String]!` `attributeNames`) and shows `name · value · value` — in the picker rows and for the current value (looked up by rtId; the field value keeps its plain name). Values are formatted by the target's CK value type (`EntityFormService.resolve` attaches `reference.displayAttributeInfo`): ENUM key → enum name (e.g. channel `0` → "Release"), BOOLEAN → the `toggleOn`/`toggleOff` labels, DATE_TIME → localized date and time, arrays comma-separated, records skipped (AB#5547; never list a secret attribute — attributes marked secret on the target are dropped, and a SECRET value is never returned anyway). |
| records | Table with add / remove / move / edit; rows are edited in a dialog generated from the record's CK attributes. Nested records are read-only. |
| unsupported (BINARY, GEOSPATIAL_POINT, TIME_SPAN, …) | Read-only display |

**Runtime state is never generated as an editable field.** Generated fields (`form-default`,
"Further attributes") whose attribute is in `RUNTIME_STATE_ATTRIBUTES` (`core/attribute-path.ts`:
deployment / communication / configuration state, last errors and their timestamps, status
message, last synced sequence number, lifecycle state, last activity, on-demand flags) are
read-only, like the engine-stamped `rtBlueprint*` attributes. It is a documented list because the
CK `ownership: RuntimeState` marker is not in the schema the library is generated from; a field a
form defines explicitly keeps its own `ReadOnly`.

## Form resolution (summary)

1. Forms targeting the exact type win; otherwise the nearest ancestor with forms that set
   `IncludeDerivedTypes` supplies the candidates (`form-default` targets `System/Entity`).
2. Tenant forms beat seeded forms (empty `RtBlueprintSource`), then higher `Priority`, then
   `rtWellKnownName` / `rtId` ascending (deterministic tie-break).
3. No match → built-in default form with a warning. Forms are never merged.
   Archive correction forms (category `ArchiveCorrection`) are never candidates.
4. Attribute paths match case-insensitively (forms write `Host`, CK names are `host`); unknown
   paths are skipped, dotted paths are skipped with a warning; unmentioned attributes go to a
   generated "Further attributes" section unless `GenerateRemainingFields: false`.

## Known backend limits

- **CK record attributes always report `isOptional: false`.** Record sub-fields are therefore
  treated as optional in the UI; the server still enforces mandatory sub-attributes and answers
  `ASSET1004`.
- **The `attributeNames` filter is applied inside records too.** Reading a record attribute
  returns its rows with empty `attributes` unless the record's sub-attribute names are listed as
  well, so `readAttributeNames` contains them. When a sub-attribute name equals a fallback
  (non-SECRET) secret top-level attribute name it is dropped and the record field becomes
  read-only (warning), so a save cannot erase that sub-value. A top-level SECRET name does not block
  only when every record member of that name is a SECRET too (the server redacts both). If a
  NON-SECRET member shares the name, listing it would return that member in clear text: the name is
  not listed, the record field becomes read-only and the SECRET falls back to the presence probe.
- The edit flow relies on a partial `RtEntityUpdate` keeping the attributes that are not sent
  (unchanged values, secrets). That is what makes the write-only secret handling safe.

## Tests

Specs live next to the sources and run with the octo-ui test target
(`../**/*.spec.ts`). `@meshmakers/octo-ui` resolves to `dist`, so build first:

```bash
npm run build:octo-ui && npm run test:octo-ui
```

Demo: `demo-app` → `demos/entity-forms` (SFTP configuration form).
