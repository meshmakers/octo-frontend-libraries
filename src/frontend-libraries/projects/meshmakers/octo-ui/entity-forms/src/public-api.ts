/*
 * Public API Surface of @meshmakers/octo-ui/entity-forms (AB#5522)
 *
 * Form-driven list / create / edit pages for runtime entities, configured by the tenant's
 * System.UI/EntityForm definitions (with a built-in default form as fallback). Lives in its own
 * secondary entry point so hosts that do not render entity forms keep the primary
 * `@meshmakers/octo-ui` bundle unchanged. See ../README.md.
 */

// --- Contract types and messages ---
export * from './models/entity-form.models';
export * from './entity-forms.messages';

// --- Services ---
export * from './services/entity-form.service';
export * from './services/entity-form-data.service';
export * from './services/entity-form-data-adapter';

// --- Components ---
export * from './form/entity-form.component';
export { EntityFormReferenceFieldComponent } from './form/reference/entity-form-reference-field.component';
export { EntityFormRecordsFieldComponent } from './form/records/entity-form-records-field.component';
export { EntityFormSecretEditorComponent } from './form/editors/entity-form-secret-editor.component';
export type { EntityFormRecordColumn } from './form/records/entity-form-records-field.component';
export * from './list/entity-list.component';
export * from './list/entity-list-data-source.directive';
export * from './page/entity-page.component';
export * from './page/entity-page-actions.directive';

// --- Routes ---
export * from './page/entity-page.routes';

// --- Pure functions (form parsing / resolution, reusable by hosts such as the Studio) ---
export { parseEntityForm, parseEntityForms } from './core/entity-form-parser';
export type { RawRtEntityRow } from './core/entity-form-parser';
export {
  pickEntityForm,
  pickArchiveCorrectionForm,
  resolveEntityForm,
  resolveEntityFormDefinition,
  autoEditorFor,
  associationFieldKey,
  isEditorCompatible,
  DEFAULT_SECTION_KEY,
  GENERATED_SECTION_KEY,
  DEFAULT_GENERATED_SECTION_TITLE,
} from './core/entity-form-resolver';
export type { EntityFormSource, ResolveEntityFormOptions } from './core/entity-form-resolver';
export {
  ARCHIVE_CORRECTION_FORM_CATEGORY,
  ARCHIVE_CORRECTION_FORM_NAME_PREFIX,
  archiveCorrectionFormName,
  isArchiveCorrectionForm,
  matchesArchiveCorrectionFormName,
} from './core/archive-correction-form';
export { entityFormCatalog, entityFormKey, entityFormTypeTitles, ckTypeDisplayName } from './core/entity-form-catalog';
export { humanizeCkTypeName, ckTypeShortName } from './core/ck-type-name';
export type { EntityFormCatalogEntry } from './core/entity-form-catalog';
export { BUILT_IN_DEFAULT_FORM } from './core/built-in-default-form';
export { ENTITY_FORM_FALLBACK_FORMS, withFallbackForms, selectFallbackForms, isChainEndForm } from './core/fallback-forms';
export {
  ENTITY_FORM_ACTION_CONFIRMATION,
  ENTITY_FORM_DANGER_CONFIRMATION,
  confirmEntityFormAction,
  confirmEntityFormDanger,
  entityDeleteConfirmation,
} from './core/action-confirmation';
export {
  ENTITY_FORM_BEFORE_SAVE,
  EntityFormSaveVeto,
  isEntityFormSaveVeto,
  runEntityFormBeforeSave,
} from './core/before-save';
export type {
  EntityFormBeforeSaveHook,
  EntityFormBeforeSaveContext,
  EntityFormBeforeSaveResult,
  EntityFormBeforeSaveOutcome,
} from './core/before-save';
export {
  ENTITY_FORM_CROSS_FIELD_VALIDATORS,
  provideEntityFormCrossFieldValidators,
  flattenCrossFieldValidators,
  crossFieldValidatorApplies,
  runCrossFieldValidators,
} from './core/cross-field-validation';
export type {
  EntityFormCrossFieldValidator,
  EntityFormCrossFieldValidatorProvision,
  EntityFormCrossFieldContext,
  EntityFormCrossFieldErrors,
  EntityFormFieldHintsProvider,
} from './core/cross-field-validation';
export { ENTITY_FORM_SECRET_KEY_RING_CONFIGURED, ENTITY_FORM_SECRET_PLACEHOLDER_VALUES } from './core/secret-write-availability';
export {
  ENTITY_FORM_UNSET_PLACEHOLDER_VALUES,
  entityFormUnsetPlaceholderLookup,
  entityFormUnsetPlaceholderFields,
  isEntityFormUnsetPlaceholder,
} from './core/unset-placeholders';
export type {
  EntityFormUnsetPlaceholderValues,
  EntityFormUnsetPlaceholderLookup,
  EntityFormUnsetPlaceholderTarget,
} from './core/unset-placeholders';
export {
  ENTITY_FORM_LABEL_RESOLVER,
  resolveEntityFormLabel,
  localizeEntityForm,
  localizeEntityListColumns,
  localizeEntityFormTitle,
  createDefaultEntityFormLabelResolver,
  injectDefaultEntityFormLabelResolver,
  createCkEntityFormLabelResolver,
  createDefaultEntityFormLabelChain,
  entityFormSeedLabelId,
  ENTITY_FORM_LABELS_I18N_PREFIX,
} from './core/entity-form-labels';
export { DEFAULT_ENTITY_FORM_SEED_LABELS } from './core/entity-form-seed-labels';
export type { EntityFormLabelResolver, EntityFormLabelRequest, EntityFormLabelKind } from './core/entity-form-labels';
export {
  entityFormPrefillState,
  mergeEntityFormPrefill,
  canonicaliseEntityFormPrefill,
} from './core/entity-form-prefill';
export type { EntityFormPrefillValues, EntityFormPrefillOptions } from './core/entity-form-prefill';
export { resolveListDefaultSort } from './core/entity-form-resolver';
export type { EntityFormActionConfirmation, EntityFormActionRequest, EntityFormDangerConfirmation } from './core/action-confirmation';
export { canonicalisePath, SYSTEM_PROPERTIES, toKebabTypeKey } from './core/attribute-path';
export type { CanonicalPath } from './core/attribute-path';
export { parseVisibleWhen, isVisible } from './core/visible-when';
export { toFormValue, toAttributeInputs, parseDefault } from './core/entity-form-value-mapper';
export { buildChangeSet, associationRoleName } from './core/change-set-builder';
export type { BuildChangeSetOptions, EntityFormReferenceValue } from './core/change-set-builder';
export { toCkTypeInfo, toCkRecordInfo, isSecretMetaData, secretMetaDataMarker } from './core/ck-metadata';
// --- System CK labels (AB#6168): attribute and enum value labels with humanized fallback ---
export {
  CK_ATTRIBUTE_LABELS_I18N_PREFIX,
  CK_ENUM_LABELS_I18N_PREFIX,
  CK_DISPLAY_NAME_SOURCE,
  ckModelIdOf,
  normalizeCkEnumId,
  normalizeCkEnumValue,
  humanizeCkIdentifier,
  ckAttributeLabelKey,
  ckEnumIdOfAttribute,
  uniqueCkEnumIdOfAttribute,
  ckEnumValueLabelKey,
  createCkLabels,
  injectCkLabels,
  createCkValueLabelResolver,
  injectCkValueLabelResolver,
} from './ck-labels/ck-labels';
export type {
  CkLabelKind,
  CkLabelRequest,
  CkLabels,
  CkDisplayNameSource,
  CkValueLabelRequest,
  CkValueLabelResolver,
} from './ck-labels/ck-labels';
export { CK_LABEL_MODELS, CK_LABEL_ENUM_ATTRIBUTES } from './ck-labels/ck-labels.generated';
export {
  CK_ATTRIBUTE_ORIGIN_SOURCE,
  createCkAttributeOriginSource,
  defaultCkAttributeOriginSource,
  toRtCkTypeId,
} from './ck-labels/ck-attribute-origins';
export type { CkAttributeOriginSource, CkAttributeOriginEntry, CkAttributeOriginLoadResult, CkAttributeOriginSourceOptions } from './ck-labels/ck-attribute-origins';
