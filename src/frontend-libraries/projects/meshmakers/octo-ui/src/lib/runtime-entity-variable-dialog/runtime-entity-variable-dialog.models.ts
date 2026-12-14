/**
 * Input data for the RuntimeEntityVariableDialog.
 */
export interface RuntimeEntityVariableDialogData {
  /** Pre-populated CK type ID for editing */
  entityCkTypeId?: string;
  /** Pre-populated entity runtime ID for editing */
  entityRtId?: string;
  /** Pre-populated entity display name for editing */
  entityDisplayName?: string;
  /** Pre-selected attribute mappings for editing */
  selectedAttributes?: RuntimeEntityVariableMapping[];
  /** Existing variable names (for duplicate detection) */
  existingVariableNames?: string[];
}

/**
 * A mapping from a variable name to an entity attribute path.
 */
export interface RuntimeEntityVariableMapping {
  name: string;
  attributePath: string;
  attributeValueType?: string;
}

/**
 * Result returned when the dialog is confirmed.
 */
export interface RuntimeEntityVariableDialogResult {
  entityCkTypeId: string;
  entityRtId: string;
  entityDisplayName: string;
  variables: RuntimeEntityVariableMapping[];
}

/** Text area of the runtime entity variable dialog (`MM.OCTO_UI.RUNTIME_ENTITY_VARIABLE_DIALOG.*`). */
export const RUNTIME_ENTITY_VARIABLE_DIALOG_I18N_AREA = 'RUNTIME_ENTITY_VARIABLE_DIALOG';

/**
 * English defaults of the runtime entity variable dialog, mirrored in `i18n/en.json`. The dialog shows
 * them in the host language (`MM_TRANSLATE` / `MM_LANGUAGE`), including the column headers of the
 * entity search dialog, which follow a language switch while it is open.
 */
export const DEFAULT_RUNTIME_ENTITY_VARIABLE_DIALOG_MESSAGES = {
  windowTitle: 'Runtime Entity Variables',
  ckTypeLabel: 'CK Type',
  ckTypePlaceholder: 'Select CK Type...',
  entityLabel: 'Entity',
  entityPlaceholder: 'Select Entity...',
  entityDialogTitle: 'Select Entity',
  attributesLabel: 'Attributes',
  selectAttributes: 'Select Attributes...',
  attributeSelectorTitle: 'Select Attributes',
  columnVariableName: 'Variable Name',
  columnAttributePath: 'Attribute Path',
  columnType: 'Type',
  remove: 'Remove',
  nameRequired: 'Name required',
  nameInvalid: 'Invalid name',
  nameDuplicate: 'Duplicate',
  cancel: 'Cancel',
  ok: 'OK',
  entityColumnName: 'Name',
  entityColumnDescription: 'Description',
  entityColumnRtId: 'RT-ID',
  entityColumnCkType: 'CK Type',
};
