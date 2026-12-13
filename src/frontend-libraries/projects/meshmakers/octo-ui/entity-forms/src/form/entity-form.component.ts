import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  ElementRef,
  afterNextRender,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn } from '@angular/forms';
import { CronBuilderComponent } from '@meshmakers/shared-ui';
import { KENDO_SVGICON } from '@progress/kendo-angular-icons';
import { KENDO_DATETIMEPICKER } from '@progress/kendo-angular-dateinputs';
import { KENDO_DROPDOWNLIST } from '@progress/kendo-angular-dropdowns';
import {
  KENDO_NUMERICTEXTBOX,
  KENDO_SWITCH,
  KENDO_TEXTAREA,
  KENDO_TEXTBOX,
} from '@progress/kendo-angular-inputs';
import { chevronDownIcon, chevronRightIcon } from '@progress/kendo-svg-icons';
import { isSecretValueType } from '@meshmakers/octo-services';
import { Subscription } from 'rxjs';
import { ENTITY_FORM_SECRET_KEY_RING_CONFIGURED } from '../core/secret-write-availability';
import {
  ENTITY_FORM_UNSET_PLACEHOLDER_VALUES,
  entityFormUnsetPlaceholderFields,
  entityFormUnsetPlaceholderLookup,
} from '../core/unset-placeholders';
import { buildChangeSet } from '../core/change-set-builder';
import {
  ENTITY_FORM_CROSS_FIELD_VALIDATORS,
  EntityFormCrossFieldValidator,
  EntityFormFieldHintsProvider,
  flattenCrossFieldValidators,
  runCrossFieldValidators,
} from '../core/cross-field-validation';
import { formValuesEqual } from '../core/entity-form-value-mapper';
import {
  ENTITY_FORM_DATA_ADAPTER,
  EntityFormDataAdapter,
  EntityFormDataContext,
  EntityFormSaveResult,
  RtEntityFormDataAdapter,
} from '../services/entity-form-data-adapter';
import { isVisible } from '../core/visible-when';
import { ENTITY_FORM_LABEL_RESOLVER, EntityFormLabelResolver, localizeEntityForm } from '../core/entity-form-labels';
import {
  ENTITY_FORM_BEFORE_SAVE,
  EntityFormBeforeSaveHook,
  EntityFormBeforeSaveOutcome,
  runEntityFormBeforeSave,
} from '../core/before-save';
import {
  canonicaliseEntityFormPrefill,
  entityFormPrefillField,
  EntityFormPrefillValues,
  mergeEntityFormPrefill,
  toReferenceValue,
} from '../core/entity-form-prefill';
import {
  DEFAULT_ENTITY_FORMS_MESSAGES,
  EntityFormsMessages,
  formatEntityFormsMessage,
  injectEntityFormsMessages,
} from '../entity-forms.messages';
import {
  CkAttributeInfo,
  CkRecordInfo,
  EntityFormChangeSet,
  EntityFormFieldHint,
  EntityFormMode,
  EntityFormValueState,
  ResolvedEntityForm,
  ResolvedField,
  ResolvedSection,
} from '../models/entity-form.models';
import { EntityFormRecordsFieldComponent } from './records/entity-form-records-field.component';
import { EntityFormReferenceFieldComponent } from './reference/entity-form-reference-field.component';
import { EntityFormChipsEditorComponent } from './editors/entity-form-chips-editor.component';
import { EntityFormSecretEditorComponent } from './editors/entity-form-secret-editor.component';
import {
  allFields,
  buildFormGroup,
  cloneValue,
  emptyValue,
  isFieldReadOnly,
  isFormReadOnly,
  isSecretRequired,
} from './entity-form-controls';
import { EntityFormFieldComponent, EntityFormSecretState } from './entity-form-field.component';

/** Integer value types: the number editor uses 0 decimals for these. */
const INTEGER_TYPES = ['INT', 'INTEGER', 'INT_64', 'INTEGER_64'];

/**
 * Renders a {@link ResolvedEntityForm} as a reactive form: sections (1 or 2 columns,
 * collapsible), one field shell per field and the editor chosen by the resolver.
 *
 * Rules applied here (see the plan, §2.4):
 * - A field hidden by `VisibleWhen` has its control disabled, so it neither validates nor appears
 *   in the change set. `Path=*` on a secret source counts the server-side presence as a value.
 * - Secrets are never prefilled; the badge says whether a value is set (also for read-only users).
 *   Empty = unchanged. An optional SECRET can be cleared: the clear is staged and sent on Save as
 *   `clearSecretAttributes` (mutually exclusive with a new value). Without a key ring
 *   (`ENTITY_FORM_SECRET_KEY_RING_CONFIGURED` = false) secret inputs are disabled with a hint; the
 *   signal may change at any time (status loaded asynchronously) and the controls follow it. In
 *   create mode a required secret that cannot be entered blocks the form: `isValid()` is false and
 *   `saveBlockedReason()` names the fields, so hosts disable Create with that reason (Q17: no late
 *   `SecretEncryptionNotConfigured` / "required secret missing" error on save).
 * - `afterCreate` fields are read-only outside create mode; `readOnly`, `view` mode or
 *   `capabilities.canEdit === false` (edit mode) make every field read-only.
 * - The change set holds only dirty controls (D6), built by `buildChangeSet`.
 * - Texts (labels, help, sections, enum options, record columns) go through the label resolver
 *   (`labelResolver` input or `ENTITY_FORM_LABEL_RESOLVER`, AB#5623); a language change re-renders
 *   the texts without rebuilding the controls.
 * - Host prefill (AB#5623): `initialValues` in create mode, `patchValues()` at any time.
 * - Before-save hook (AB#5623): `beforeSave` input / `ENTITY_FORM_BEFORE_SAVE`, applied by
 *   {@link getChangeSetForSave}; secrets reach it only as values typed into this form.
 * - Unset placeholders (AB#5623, `ENTITY_FORM_UNSET_PLACEHOLDER_VALUES`): a non-secret field whose
 *   stored / default / prefilled value is a listed placeholder starts empty with the
 *   `notConfigured` hint; untouched it is not part of the change set, so the placeholder is never
 *   written back. Secrets are never affected.
 */
@Component({
  selector: 'mm-entity-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    KENDO_TEXTBOX,
    KENDO_TEXTAREA,
    KENDO_NUMERICTEXTBOX,
    KENDO_SWITCH,
    KENDO_DROPDOWNLIST,
    KENDO_DATETIMEPICKER,
    KENDO_SVGICON,
    CronBuilderComponent,
    EntityFormFieldComponent,
    EntityFormChipsEditorComponent,
    EntityFormSecretEditorComponent,
    EntityFormReferenceFieldComponent,
    EntityFormRecordsFieldComponent,
  ],
  templateUrl: './entity-form.component.html',
  styleUrl: './entity-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EntityFormComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly keyRingConfigured = inject(ENTITY_FORM_SECRET_KEY_RING_CONFIGURED, { optional: true });
  private readonly injectedLabelResolver = inject(ENTITY_FORM_LABEL_RESOLVER, { optional: true });
  private readonly injectedBeforeSave = inject(ENTITY_FORM_BEFORE_SAVE, { optional: true });
  private readonly injectedDataAdapter = inject(ENTITY_FORM_DATA_ADAPTER, { optional: true });
  private readonly injectedCrossFieldValidators = flattenCrossFieldValidators(
    inject(ENTITY_FORM_CROSS_FIELD_VALIDATORS, { optional: true }),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly unsetPlaceholders = entityFormUnsetPlaceholderLookup(inject(ENTITY_FORM_UNSET_PLACEHOLDER_VALUES, { optional: true }));

  // --- Inputs ---
  readonly model = input.required<ResolvedEntityForm>();
  readonly mode = input<EntityFormMode>('create');
  readonly state = input<EntityFormValueState | null | undefined>(undefined);
  readonly readOnly = input(false);
  readonly messages = input<Partial<EntityFormsMessages>>({});
  /** Record metadata keyed by versioned ckRecordId; improves type conversion of record sub-values. */
  readonly records = input<Record<string, CkRecordInfo>>({});
  /**
   * Translates field labels, help texts, section titles, enum option texts and record columns
   * (AB#5623). Wins over `ENTITY_FORM_LABEL_RESOLVER`; absent = the token (by default the seeded-form translation).
   */
  readonly labelResolver = input<EntityFormLabelResolver | null | undefined>(undefined);
  /**
   * Host prefill of a create form (AB#5623), keyed by field key / attribute name (any casing).
   * Wins over the field defaults and over `state.values`; secrets are never prefilled. The values
   * are the starting point of the form (not "dirty"); a create sends every non-empty value anyway.
   * Ignored in edit / view mode — use {@link patchValues} there.
   */
  readonly initialValues = input<EntityFormPrefillValues | null | undefined>(undefined);
  /**
   * Hook run by {@link getChangeSetForSave} (AB#5623): may modify the change set or veto the save.
   * Wins over `ENTITY_FORM_BEFORE_SAVE`. `mm-entity-page` runs its own (input > route data >
   * token), so set it there when the page saves. See `EntityFormBeforeSaveHook`.
   */
  readonly beforeSave = input<EntityFormBeforeSaveHook | null | undefined>(undefined);

  /**
   * Host cross-field validators (AB#7422), applied in addition to the ones registered with
   * `provideEntityFormCrossFieldValidators` / `ENTITY_FORM_CROSS_FIELD_VALIDATORS`. A validator
   * names the fields that break a rule over several fields; those fields are invalid (message
   * shown immediately) and the form cannot be saved until the rule holds.
   */
  readonly crossFieldValidators = input<readonly EntityFormCrossFieldValidator[] | null | undefined>(undefined);
  /**
   * Host marks on fields (AB#7422), e.g. the field named by the last failed deployment: key = field
   * key or attribute name (any casing), value = the text shown under the field. A mark is
   * informational — it never blocks saving — and disappears as soon as the user edits that field.
   */
  readonly fieldErrors = input<Readonly<Record<string, string>> | null | undefined>(undefined);

  /**
   * Host hints under fields (AB#7423): called with the current values of the form on every change; the
   * returned hints (text and an optional action link) are shown under their fields. Informational only.
   */
  readonly fieldHints = input<EntityFormFieldHintsProvider | null | undefined>(undefined);

  /**
   * Where {@link save} writes the values (AB#8591). Wins over `ENTITY_FORM_DATA_ADAPTER`; without both the
   * runtime-entity adapter (`RtEntityFormDataAdapter`, GraphQL) applies. See `EntityFormDataAdapter`.
   */
  readonly dataAdapter = input<EntityFormDataAdapter | null | undefined>(undefined);

  // --- Outputs ---
  /** The action link of a field hint was activated (`actionId` as given by the host, `key` = field key). */
  readonly fieldHintAction = output<{ key: string; actionId: string }>();
  readonly changeSetChange = output<EntityFormChangeSet>();
  readonly validChange = output<boolean>();
  readonly dirtyChange = output<boolean>();

  // --- Icons (node_modules imports are safe as field initialisers) ---
  protected readonly chevronDownIcon = chevronDownIcon;
  protected readonly chevronRightIcon = chevronRightIcon;
  /** Stable empty list for reference fields without display attributes. */
  protected readonly noDisplayAttributes: readonly string[] = [];
  protected readonly noDisplayAttributeInfo: readonly CkAttributeInfo[] = [];

  // --- State ---
  private readonly resolveMessages = injectEntityFormsMessages();
  protected readonly resolvedMessages = computed(() => this.resolveMessages(this.messages()));
  /** The effective label resolver (input, else the injected one, else none). */
  private readonly effectiveLabelResolver = computed(() => this.labelResolver() ?? this.injectedLabelResolver ?? null);
  /**
   * The model as rendered: every text passed through the label resolver (AB#5623). Keys are
   * unchanged, so the controls built from {@link model} match it.
   */
  protected readonly view = computed(() => localizeEntityForm(this.model(), this.effectiveLabelResolver(), this.resolvedMessages()));
  protected readonly form = signal<FormGroup<Record<string, FormControl<unknown>>>>(new FormGroup({}));
  /** Bumped on every form event so OnPush children re-evaluate errors. */
  protected readonly revision = signal(0);
  /** Raw values (disabled controls included) for VisibleWhen evaluation. */
  private readonly rawValues = signal<Record<string, unknown>>({});
  private readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());
  /** True while {@link save} runs; a second call meanwhile resolves `failure: 'busy'` without calling the adapter. */
  private saveInFlight = false;
  /** Field errors of the last {@link save} by field key (AB#8591); shown until the user edits the field. */
  private readonly saveFieldErrors = signal<Readonly<Record<string, string>>>({});
  /** Current cross-field errors by field key (the control validators read it; see {@link refreshCrossFieldErrors}). */
  private crossFieldErrorMap: Readonly<Record<string, string>> = {};
  /** Host field marks by field key. */
  protected readonly hostFieldMarks = computed<Readonly<Record<string, string>>>(() => {
    const marks = { ...(this.fieldErrors() ?? {}), ...this.saveFieldErrors() };
    if (Object.keys(marks).length === 0) {
      return {};
    }
    const byName = new Map<string, string>();
    for (const f of allFields(this.model())) {
      byName.set(f.key.toLowerCase(), f.key);
      if (f.attributeName) {
        byName.set(f.attributeName.toLowerCase(), f.key);
      }
    }
    const out: Record<string, string> = {};
    for (const [name, message] of Object.entries(marks)) {
      const key = byName.get(name.toLowerCase());
      if (key && message) {
        out[key] = message;
      }
    }
    return out;
  });
  /** Host hints by field key, re-evaluated when the values change. */
  protected readonly hostHints = computed<Readonly<Record<string, EntityFormFieldHint>>>(() => {
    const provider = this.fieldHints();
    if (!provider) {
      return {};
    }
    const model = this.model();
    let answer: Readonly<Record<string, EntityFormFieldHint>> | null | undefined;
    try {
      answer = provider({ values: this.rawValues(), form: model, mode: this.mode() });
    } catch (error) {
      console.error('mm-entity-form: a field hints provider failed and was ignored', error);
      return {};
    }
    const byName = new Map<string, string>();
    for (const f of allFields(model)) {
      byName.set(f.key.toLowerCase(), f.key);
      if (f.attributeName) {
        byName.set(f.attributeName.toLowerCase(), f.key);
      }
    }
    const out: Record<string, EntityFormFieldHint> = {};
    for (const [name, hint] of Object.entries(answer ?? {})) {
      const key = byName.get(name.toLowerCase());
      if (key && hint?.text) {
        out[key] = hint;
      }
    }
    return out;
  });
  /** Keys of the fields whose stored value was an unset placeholder (AB#5623); they start empty. */
  protected readonly unsetPlaceholderFields = signal<ReadonlySet<string>>(new Set<string>());
  /** attributeNames of secrets whose clear is staged for the next save (Q8). */
  private readonly clearedSecrets = signal<ReadonlySet<string>>(new Set<string>());
  /** Value snapshot taken when the form was built (D6 baseline). */
  private baselineValues: Record<string, unknown> = {};
  /** The state the form was built from (input `state` plus host prefill). */
  private builtState: EntityFormValueState | null = null;
  private formSub?: Subscription;
  private lastValid?: boolean;
  private lastDirty?: boolean;

  protected readonly secretPresence = computed<Record<string, boolean>>(() => this.state()?.secretPresence ?? {});
  protected readonly formReadOnly = computed(() => isFormReadOnly(this.model(), this.mode(), this.readOnly()));
  /** No key ring in this environment (Q17): secret inputs are disabled with a hint. */
  protected readonly secretWritesDisabled = computed(() => this.keyRingConfigured?.() === false);
  /** The `secretWritesDisabled` value the controls were last enabled / disabled for. */
  private appliedSecretWritesDisabled?: boolean;

  /** Visibility per field key, from VisibleWhen and the current raw values. */
  protected readonly visibility = computed<Record<string, boolean>>(() => {
    const values = this.rawValues();
    const presence = this.secretPresence();
    const fields = allFields(this.model());
    const byKey = new Map(fields.map((f) => [f.key, f]));
    const result: Record<string, boolean> = {};
    for (const f of fields) {
      const source = f.visibleWhen ? byKey.get(f.visibleWhen.path) : undefined;
      result[f.key] = isVisible(f.visibleWhen, values, presence, source?.enumOptions);
    }
    return result;
  });

  /**
   * Why the form cannot be saved although every enabled control is valid, or `null`: in create
   * mode without a key ring (Q17), a visible, writable, required secret cannot be entered — the
   * server would reject the create (required secret missing). Hosts disable Create and show this.
   * In edit mode a missing required secret does not block saving other fields (the server only
   * enforces required secrets on create).
   */
  readonly saveBlockedReason = computed<string | null>(() => {
    if (!this.secretWritesDisabled() || this.mode() !== 'create' || this.formReadOnly()) {
      return null;
    }
    const vis = this.visibility();
    const presence = this.secretPresence();
    // Only SECRET-typed fields need the key ring; name-rule / metadata secrets are stored as plain values.
    const labels = allFields(this.view())
      .filter((f) => f.secret && isSecretValueType(f.valueType) && vis[f.key] !== false
        && !isFieldReadOnly(f, 'create', false) && isSecretRequired(f, 'create', presence))
      .map((f) => f.label);
    return labels.length
      ? formatEntityFormsMessage(this.resolvedMessages().secretRequiredWritesDisabled, { fields: labels.join(', ') })
      : null;
  });

  /** Default item of optional enum dropdowns. */
  protected readonly enumDefaultItem = computed(() => ({ key: null, name: this.resolvedMessages().enumPlaceholder }));

  constructor() {
    effect(() => {
      const model = this.model();
      const mode = this.mode();
      const state = this.state();
      const readOnly = this.readOnly();
      const initialValues = this.initialValues();
      untracked(() => this.rebuild(model, mode, this.withPrefill(model, mode, state ?? null, initialValues), readOnly));
    });
    // Validators that arrive or change after the form was built (async source, conditional binding): re-validate.
    effect(() => {
      this.crossFieldValidators();
      untracked(() => {
        if (this.refreshCrossFieldErrors()) {
          this.bump();
          this.emitState();
        }
      });
    });
    // The key ring status arrives asynchronously (and may change): re-apply the enabled state of
    // the secret controls whenever it flips after the form was built.
    effect(() => {
      const disabled = this.secretWritesDisabled();
      untracked(() => {
        if (this.appliedSecretWritesDisabled === undefined || this.appliedSecretWritesDisabled === disabled) {
          return;
        }
        this.applyVisibility();
        this.bump();
        this.emitState();
      });
    });
    this.destroyRef.onDestroy(() => this.formSub?.unsubscribe());
  }

  // --- Public API ---

  /** Change set of the current values (only dirty controls on edit). */
  getChangeSet(): EntityFormChangeSet {
    const mode = this.mode();
    const changeSet = buildChangeSet(
      this.baselineValues,
      this.enabledValues(),
      this.model(),
      mode,
      this.secretPresence(),
      { records: this.records(), clearedSecrets: this.clearedSecrets() },
    );
    // A host-prefilled well-known name (singleton create) is carried even when its field is
    // read-only or not part of the form.
    const prefilled = this.builtState?.rtWellKnownName ?? this.state()?.rtWellKnownName;
    if (mode === 'create' && !changeSet.rtWellKnownName && typeof prefilled === 'string' && prefilled.trim()) {
      changeSet.rtWellKnownName = prefilled.trim();
      changeSet.isEmpty = false;
    }
    return changeSet;
  }

  /**
   * The change set to save, after the before-save hook (`beforeSave` input, else
   * `ENTITY_FORM_BEFORE_SAVE`; AB#5623) — for hosts that render `mm-entity-form` and save
   * themselves. The form never shows notifications: on `veto` / `error` the host tells the user
   * (e.g. `outcome.message ?? messages.saveVetoed`). View mode, and an edit form without changes,
   * skip the hook. `context.rtId` names the edited entity; `context.ckTypeId` defaults to the
   * form's runtime CK type.
   */
  async getChangeSetForSave(context: { rtId?: string; ckTypeId?: string } = {}): Promise<EntityFormBeforeSaveOutcome> {
    const changeSet = this.getChangeSet();
    const mode = this.mode();
    if (mode === 'view' || (mode === 'edit' && changeSet.isEmpty)) {
      return { kind: 'save', changeSet };
    }
    const model = this.model();
    return runEntityFormBeforeSave(this.beforeSave() ?? this.injectedBeforeSave ?? null, changeSet, {
      mode,
      ckTypeId: context.ckTypeId ?? model.rtCkTypeId,
      ...(context.rtId ? { rtId: context.rtId } : {}),
      form: model,
    });
  }

  /**
   * Saves through the data adapter (AB#8591): the `dataAdapter` input, else `ENTITY_FORM_DATA_ADAPTER`, else the
   * runtime-entity adapter. Validates first (an invalid form marks its fields and resolves `failure: 'invalid'`
   * without calling the adapter), then applies the before-save hook ({@link getChangeSetForSave}; a veto resolves
   * `failure: 'vetoed'`), then calls `adapter.save(context, changeSet, values)` with the current values of every
   * field. An edit without changes resolves `{ applied: true }` without calling the adapter. A call while a save
   * is still running resolves `failure: 'busy'` and does not call the adapter again.
   *
   * `result.fieldErrors` are shown under their fields (key = field key or attribute name) and the focus moves to the
   * first of them; each mark disappears as soon as the user edits that field. The form never notifies: the host shows
   * `result.message` and reacts to `result.failure`. A rejected adapter promise propagates to the caller.
   * `context` is passed to the adapter as given, with `model` and `mode` filled from this form when absent.
   */
  async save(context: Partial<EntityFormDataContext> = {}): Promise<EntityFormSaveResult> {
    if (this.saveInFlight) {
      return { applied: false, failure: 'busy' };
    }
    this.saveInFlight = true;
    try {
      return await this.saveOnce(context);
    } finally {
      this.saveInFlight = false;
    }
  }

  private async saveOnce(context: Partial<EntityFormDataContext>): Promise<EntityFormSaveResult> {
    this.showSaveFieldErrors(null);
    if (!this.isValid()) {
      this.markAllAsTouched();
      return { applied: false, failure: 'invalid' };
    }
    const full = { ...context, model: context.model ?? this.model(), mode: context.mode ?? this.mode() } as EntityFormDataContext;
    const outcome = await this.getChangeSetForSave({ rtId: full.rtId, ckTypeId: full.ckTypeId });
    if (outcome.kind === 'veto') {
      return { applied: false, failure: 'vetoed', ...(outcome.message ? { message: outcome.message } : {}) };
    }
    if (outcome.kind === 'error') {
      throw outcome.error;
    }
    if (full.mode !== 'create' && outcome.changeSet.isEmpty) {
      return { applied: true };
    }
    const adapter = this.dataAdapter() ?? this.injectedDataAdapter ?? this.injector.get(RtEntityFormDataAdapter);
    const result = await adapter.save(full, outcome.changeSet, this.getValues());
    if (!result.applied && result.fieldErrors) {
      this.showSaveFieldErrors(result.fieldErrors);
    }
    return result;
  }

  /** Current values of every field in form shape, keyed by field key (also disabled and unchanged fields). */
  getValues(): Record<string, unknown> {
    return cloneValue(this.form().getRawValue()) as Record<string, unknown>;
  }

  /**
   * Shows save errors under fields (AB#8591; key = field key or attribute name, any casing), e.g. a `fieldErrors`
   * result of a data adapter the host called itself. Each mark is shown until the user edits that field; `null`
   * clears them. The focus moves to the first marked field.
   */
  showSaveFieldErrors(errors: Readonly<Record<string, string>> | null): void {
    const marks = errors ?? {};
    this.saveFieldErrors.set(marks);
    const names = Object.keys(marks).filter((k) => !!marks[k]);
    if (names.length === 0) {
      return;
    }
    // A mark shows on a field the user has not edited since (see the field component), so the marked
    // controls start pristine again; their values stay what the user entered.
    const controls = this.form().controls;
    const byName = new Map<string, string>();
    for (const f of allFields(this.model())) {
      byName.set(f.key.toLowerCase(), f.key);
      if (f.attributeName) {
        byName.set(f.attributeName.toLowerCase(), f.key);
      }
    }
    const keys = names.map((n) => byName.get(n.toLowerCase())).filter((k): k is string => !!k);
    keys.forEach((k) => controls[k]?.markAsPristine());
    this.bump();
    if (keys[0]) {
      this.focusField(keys[0]);
    }
  }

  /** True when any editable, visible control differs from the value it was built with. */
  isDirty(): boolean {
    if (this.clearedSecrets().size > 0) {
      return true;
    }
    const current = this.enabledValues();
    return Object.keys(current).some((k) => !formValuesEqual(this.baselineValues[k], current[k]));
  }

  /** True when every enabled control is valid and nothing blocks saving ({@link saveBlockedReason}). */
  isValid(): boolean {
    const form = this.form();
    return (form.valid || form.disabled) && this.saveBlockedReason() === null;
  }

  /**
   * Marks every control as touched so validation errors become visible and moves the focus to the
   * first invalid field (AB#7422), expanding its section when it is collapsed.
   */
  markAllAsTouched(): void {
    this.form().markAllAsTouched();
    this.bump();
    this.focusFirstInvalid();
  }

  /** Focuses the first invalid, visible field in reading order. Returns its key, or `null`. */
  focusFirstInvalid(): string | null {
    const controls = this.form().controls;
    const vis = this.visibility();
    for (const section of this.view().sections) {
      for (const field of section.fields) {
        const control = controls[field.key];
        if (!control || control.disabled || !control.invalid || vis[field.key] === false) {
          continue;
        }
        return this.focusField(field.key);
      }
    }
    return null;
  }

  /**
   * Focuses the editor of a visible field (key or attribute name, any casing), expanding its section when it
   * is collapsed (AB#7423, e.g. a hint's action link that leads to another field). Returns the field key, or
   * `null` when there is no such visible field.
   */
  focusField(name: string): string | null {
    const wanted = name.toLowerCase();
    const vis = this.visibility();
    for (const section of this.view().sections) {
      for (const field of section.fields) {
        if (field.key.toLowerCase() !== wanted && field.attributeName?.toLowerCase() !== wanted) {
          continue;
        }
        if (vis[field.key] === false) {
          return null;
        }
        if (this.isCollapsed(section)) {
          this.toggleSection(section);
        }
        afterNextRender(() => {
          const root = `[data-field-key="${CSS.escape(field.key)}"]`;
          const target = this.host.nativeElement.querySelector<HTMLElement>(`${root} input, ${root} textarea, ${root} [tabindex]`);
          target?.focus();
        }, { injector: this.injector });
        return field.key;
      }
    }
    return null;
  }

  /** Rebuilds the form from the current inputs, discarding user edits. */
  reset(): void {
    this.rebuild(this.model(), this.mode(), this.withPrefill(this.model(), this.mode(), this.state() ?? null, this.initialValues()), this.readOnly());
  }

  /**
   * Sets form values from the host (AB#5623), e.g. a "Prefill from user" action. Keys are field
   * keys or attribute names (any casing). The values always count as user edits: the form gets
   * dirty (compared with the values it was built from), the unsaved-changes guard applies and the
   * change set sends them. To start a create form with values that are NOT edits, use the
   * `initialValues` input instead. Secret fields, read-only fields and unknown keys are skipped.
   * Returns the field keys that were set.
   */
  patchValues(values: EntityFormPrefillValues): string[] {
    const model = this.model();
    const form = this.form();
    const applied: string[] = [];
    for (const [key, value] of Object.entries(values ?? {})) {
      const field = entityFormPrefillField(model, key);
      const control = field ? form.controls[field.key] : undefined;
      if (!field || !control || field.secret || isFieldReadOnly(field, this.mode(), this.formReadOnly())) {
        continue;
      }
      control.setValue(cloneValue(toReferenceValue(field, value ?? null)), { emitEvent: false });
      control.markAsDirty();
      applied.push(field.key);
    }
    if (applied.length > 0) {
      // One form event for all values: VisibleWhen, validity and dirty state follow.
      form.updateValueAndValidity();
    }
    return applied;
  }

  // --- Template helpers ---

  protected control(key: string): FormControl<unknown> {
    return this.form().controls[key];
  }

  /** Host mark of the field (shown while the field is pristine), or `null`. */
  protected hostMark(field: ResolvedField): string | null {
    return this.hostFieldMarks()[field.key] ?? null;
  }

  protected hintOf(field: ResolvedField): EntityFormFieldHint | null {
    return this.hostHints()[field.key] ?? null;
  }

  protected onHintAction(field: ResolvedField, actionId: string): void {
    this.fieldHintAction.emit({ key: field.key, actionId });
  }

  protected isFieldVisible(field: ResolvedField): boolean {
    return this.visibility()[field.key] !== false;
  }

  protected visibleFieldCount(section: ResolvedSection): number {
    const vis = this.visibility();
    return section.fields.filter((f) => vis[f.key] !== false).length;
  }

  protected isCollapsed(section: ResolvedSection): boolean {
    return !!section.title && this.collapsed().has(section.key);
  }

  protected toggleSection(section: ResolvedSection): void {
    const next = new Set(this.collapsed());
    if (next.has(section.key)) {
      next.delete(section.key);
    } else {
      next.add(section.key);
    }
    this.collapsed.set(next);
  }

  protected isReadOnly(field: ResolvedField): boolean {
    return isFieldReadOnly(field, this.mode(), this.formReadOnly());
  }

  protected isRequired(field: ResolvedField): boolean {
    return field.secret ? isSecretRequired(field, this.mode(), this.secretPresence()) : field.required;
  }

  protected secretState(field: ResolvedField): EntityFormSecretState {
    if (!field.secret || this.mode() === 'create') {
      return null;
    }
    const name = field.attributeName ?? field.key;
    if (this.clearedSecrets().has(name)) {
      return 'clearStaged';
    }
    const state = this.state()?.secretStates?.[name];
    if (state?.keyMissing) {
      return 'keyMissing';
    }
    if (state ? state.isSet : this.secretPresence()[name]) {
      return 'set';
    }
    // Same rule as the secrets inventory (`needsReEntry`: NOT_SET and required, handover §7).
    return field.required && isSecretValueType(field.valueType) ? 'needsReEntry' : 'notSet';
  }

  protected secretSetAt(field: ResolvedField): Date | null {
    return this.state()?.secretStates?.[field.attributeName ?? field.key]?.setAt ?? null;
  }

  /**
   * "Clear" is offered for an optional SECRET (only SECRET attributes accept
   * `clearSecretAttributes`) that holds a value (set or key missing), in edit mode, when the field
   * is writable. Required secrets cannot be cleared (Q8).
   */
  protected canClearSecret(field: ResolvedField): boolean {
    if (!field.secret || field.required || this.mode() !== 'edit' || !isSecretValueType(field.valueType)) {
      return false;
    }
    if (isFieldReadOnly(field, this.mode(), this.formReadOnly())) {
      return false;
    }
    const state = this.secretState(field);
    return state === 'set' || state === 'keyMissing' || state === 'clearStaged';
  }

  protected isSecretClearStaged(field: ResolvedField): boolean {
    return this.clearedSecrets().has(field.attributeName ?? field.key);
  }

  /** Stages or undoes clearing a secret; a staged clear empties and disables the input. */
  protected setSecretClearStaged(field: ResolvedField, staged: boolean): void {
    const name = field.attributeName ?? field.key;
    const next = new Set(this.clearedSecrets());
    if (staged) {
      next.add(name);
      this.control(field.key)?.setValue(null, { emitEvent: false });
    } else {
      next.delete(name);
    }
    this.clearedSecrets.set(next);
    this.applyVisibility();
    this.bump();
    this.emitState();
  }

  protected placeholder(field: ResolvedField): string {
    if (this.unsetPlaceholderFields().has(field.key)) {
      return this.resolvedMessages().notConfigured ?? DEFAULT_ENTITY_FORMS_MESSAGES.notConfigured ?? '';
    }
    const state = this.secretState(field);
    if (state === 'set' || state === 'keyMissing') {
      return this.resolvedMessages().secretSetPlaceholder;
    }
    if (state === 'notSet' || state === 'needsReEntry') {
      return field.placeholder ?? this.resolvedMessages().secretNotSetPlaceholder;
    }
    return field.placeholder ?? '';
  }

  /** Q17 applies to SECRET-typed fields only (the encryption key ring is not needed for fallback secrets). */
  protected isSecretWriteBlocked(field: ResolvedField): boolean {
    return this.secretWritesDisabled() && isSecretValueType(field.valueType);
  }

  protected isIntegerField(field: ResolvedField): boolean {
    return INTEGER_TYPES.includes(field.valueType ?? '');
  }

  protected isIntArray(field: ResolvedField): boolean {
    return field.valueType === 'INT_ARRAY' || field.valueType === 'INTEGER_ARRAY';
  }

  protected displayUnsupported(field: ResolvedField): string {
    const value = this.control(field.key)?.value;
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  }

  // --- Internals ---

  /** `state` with the host prefill merged in (create mode only). */
  private withPrefill(
    model: ResolvedEntityForm,
    mode: EntityFormMode,
    state: EntityFormValueState | null,
    initialValues: EntityFormPrefillValues | null | undefined,
  ): EntityFormValueState | null {
    if (mode !== 'create' || !initialValues) {
      return state;
    }
    return mergeEntityFormPrefill(state, canonicaliseEntityFormPrefill(model, initialValues));
  }

  private rebuild(model: ResolvedEntityForm, mode: EntityFormMode, state: EntityFormValueState | null, readOnly: boolean): void {
    this.formSub?.unsubscribe();
    this.builtState = state;
    this.clearedSecrets.set(new Set<string>());
    this.saveFieldErrors.set({});
    const form = buildFormGroup(model, mode, { state, readOnly });
    this.normaliseAttributeReferences(model, form);
    this.clearUnsetPlaceholders(model, form);
    this.installCrossFieldValidators(form);
    this.form.set(form);
    this.collapsed.set(new Set(model.sections.filter((s) => s.collapsed && s.title).map((s) => s.key)));
    this.rawValues.set(form.getRawValue());
    this.applyVisibility();
    this.crossFieldErrorMap = {};
    this.refreshCrossFieldErrors();
    this.baselineValues = cloneValue(form.getRawValue());
    this.lastValid = undefined;
    this.lastDirty = undefined;
    this.formSub = form.events.subscribe(() => this.onFormEvent());
    this.bump();
    this.emitState();
  }

  /**
   * Empties the fields that hold an unset placeholder (AB#5623) before the baseline is taken, so an
   * untouched field is "no change" and the placeholder is never written back.
   */
  private clearUnsetPlaceholders(model: ResolvedEntityForm, form: FormGroup<Record<string, FormControl<unknown>>>): void {
    const keys = entityFormUnsetPlaceholderFields(model, form.getRawValue(), this.unsetPlaceholders);
    const byKey = new Map(allFields(model).map((f) => [f.key, f]));
    for (const key of keys) {
      const field = byKey.get(key);
      form.controls[key]?.setValue(field ? emptyValue(field) : null, { emitEvent: false });
    }
    this.unsetPlaceholderFields.set(new Set(keys));
  }

  /** Attribute-held references store a bare rtId; the reference editor works with an array. */
  private normaliseAttributeReferences(model: ResolvedEntityForm, form: FormGroup<Record<string, FormControl<unknown>>>): void {
    for (const field of allFields(model)) {
      if (field.kind !== 'attribute' || field.editor !== 'reference') {
        continue;
      }
      const control = form.controls[field.key];
      const v = control?.value;
      if (typeof v === 'string' && v) {
        control.setValue([{ rtId: v, ckTypeId: field.reference?.targetCkTypeId ?? '', displayName: v }], { emitEvent: false });
      } else if (v === null || v === undefined) {
        control.setValue([], { emitEvent: false });
      }
    }
  }

  private onFormEvent(): void {
    const form = this.form();
    const raw = form.getRawValue();
    if (!formValuesEqual(raw, this.rawValues())) {
      this.rawValues.set(raw);
      this.applyVisibility();
      this.refreshCrossFieldErrors();
    }
    this.bump();
    this.emitState();
  }

  /**
   * Enables/disables controls by visibility. A hidden field is always disabled; a visible field
   * is enabled unless it is read-only.
   */
  private applyVisibility(): void {
    const form = this.form();
    const vis = this.visibility();
    const mode = this.mode();
    const formReadOnly = this.formReadOnly();
    const writesDisabled = this.secretWritesDisabled();
    this.appliedSecretWritesDisabled = writesDisabled;
    for (const field of allFields(this.model())) {
      const control = form.controls[field.key];
      if (!control) {
        continue;
      }
      // The key ring only gates SECRET-typed fields (fallback secrets are plain values server-side).
      const secretBlocked = field.secret
        && ((writesDisabled && isSecretValueType(field.valueType)) || this.clearedSecrets().has(field.attributeName ?? field.key));
      const shouldEnable = vis[field.key] !== false && !isFieldReadOnly(field, mode, formReadOnly) && !secretBlocked;
      if (shouldEnable && control.disabled) {
        control.enable({ emitEvent: false });
      } else if (!shouldEnable && control.enabled) {
        control.disable({ emitEvent: false });
      }
    }
  }

  /** One validator per control that reports the current cross-field error of its field. */
  private installCrossFieldValidators(form: FormGroup<Record<string, FormControl<unknown>>>): void {
    for (const [key, control] of Object.entries(form.controls)) {
      const validator: ValidatorFn = (_control: AbstractControl): ValidationErrors | null => {
        const message = this.crossFieldErrorMap[key];
        return message ? { crossField: { message } } : null;
      };
      control.addValidators(validator);
    }
  }

  /**
   * Re-runs the cross-field validators on the enabled values and re-validates exactly the
   * controls whose error changed (`emitEvent: false`: no event loop; the caller bumps / emits).
   */
  private refreshCrossFieldErrors(): boolean {
    const validators = [...this.injectedCrossFieldValidators, ...(this.crossFieldValidators() ?? [])];
    const form = this.form();
    const next = validators.length === 0
      ? {}
      : runCrossFieldValidators(validators, this.model(), allFields(this.model()), this.enabledValues(), this.mode());
    const previous = this.crossFieldErrorMap;
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
    const changed = [...keys].filter((k) => previous[k] !== next[k]);
    if (changed.length === 0) {
      return false;
    }
    this.crossFieldErrorMap = next;
    for (const key of changed) {
      form.controls[key]?.updateValueAndValidity({ emitEvent: false, onlySelf: true });
    }
    form.updateValueAndValidity({ emitEvent: false });
    return true;
  }

  /** Values of enabled controls only (hidden and read-only fields are absent). */
  private enabledValues(): Record<string, unknown> {
    const form = this.form();
    const out: Record<string, unknown> = {};
    for (const [key, control] of Object.entries(form.controls)) {
      if (control.enabled) {
        out[key] = control.value;
      }
    }
    return out;
  }

  private emitState(): void {
    const valid = this.isValid();
    const dirty = this.isDirty();
    if (valid !== this.lastValid) {
      this.lastValid = valid;
      this.validChange.emit(valid);
    }
    if (dirty !== this.lastDirty) {
      this.lastDirty = dirty;
      this.dirtyChange.emit(dirty);
    }
    this.changeSetChange.emit(this.getChangeSet());
  }

  private bump(): void {
    this.revision.update((r) => r + 1);
  }
}
