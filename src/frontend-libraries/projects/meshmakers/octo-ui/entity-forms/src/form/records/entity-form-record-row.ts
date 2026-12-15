import { SecretState, SecretStatusLabels, formatSecretStatus, isSecretStateObject, isSecretValueType, toSecretState } from '@meshmakers/octo-services';
import type { CkAttributeInfo } from '../../models/entity-form.models';
import type { CkLabels } from '../../ck-labels/ck-labels';
import { humanize } from '../../core/entity-form-resolver';

/** One enum option of a record sub-field; `value` = the CK value name once `name` shows a label (AB#6082 M7). */
export interface RecordEnumOption {
  key: number;
  name: string;
  value?: string;
}

/**
 * CK labels of the sub-fields of one record (AB#6082 M7): the same System CK label map as the normal
 * fields, looked up under the record's model (`ckRecordId`).
 */
export interface RecordLabelContext {
  labels: CkLabels;
  ckRecordId: string | null | undefined;
}

/**
 * Editor kinds of a record sub-field. A subset of `EntityFormEditor`, derived with the auto rules
 * of the resolver (record sub-fields carry no form definition of their own).
 */
export type RecordFieldEditor = 'text' | 'number' | 'toggle' | 'enum' | 'datetime' | 'chips' | 'nested' | 'secret' | 'unsupported';

/** One editable (or read-only displayed) sub-field of a record row. */
export interface RecordFieldModel {
  attributeName: string;
  valueType: string;
  label: string;
  description?: string | null;
  editor: RecordFieldEditor;
  /** Nested records and unsupported types are shown, never edited; their value is kept as is. */
  readOnly: boolean;
  enumOptions?: RecordEnumOption[];
  /** True for INT/INTEGER arrays: chips are converted back to numbers. */
  numericChips?: boolean;
}

const NUMERIC = new Set(['INT', 'INTEGER', 'INT_64', 'INTEGER_64', 'DOUBLE']);
const DATES = new Set(['DATE_TIME', 'DATE_TIME_OFFSET']);
const NUMERIC_ARRAYS = new Set(['INT_ARRAY', 'INTEGER_ARRAY']);
const ARRAYS = new Set(['STRING_ARRAY', 'INT_ARRAY', 'INTEGER_ARRAY']);
const RECORDS = new Set(['RECORD', 'RECORD_ARRAY']);

/** Auto editor for a record sub-attribute (same table as the resolver's `auto` rule). */
export function recordFieldEditor(valueType: string): RecordFieldEditor {
  const t = (valueType ?? '').toUpperCase();
  if (isSecretValueType(t)) {
    // SECRET member (AB#5528): badge + write-only input; empty keeps the stored value (record key).
    return 'secret';
  }
  if (t === 'STRING') {
    return 'text';
  }
  if (NUMERIC.has(t)) {
    return 'number';
  }
  if (t === 'BOOLEAN') {
    return 'toggle';
  }
  if (DATES.has(t)) {
    return 'datetime';
  }
  if (t === 'ENUM') {
    return 'enum';
  }
  if (ARRAYS.has(t)) {
    return 'chips';
  }
  if (RECORDS.has(t)) {
    return 'nested';
  }
  return 'unsupported';
}

/** Turns `someAttributeName` into `Some attribute name` for a label. */
export function humanizeAttributeName(name: string): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
  if (!spaced) {
    return name;
  }
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

/**
 * Label of a record sub-attribute (AB#6082 M7): the System CK label of the record's model in the current
 * language, else {@link humanizeAttributeName}. The English map entry (the entity forms' humanized name)
 * counts as "no translation", so the English labels of the records editor stay as they were.
 */
export function recordAttributeLabel(attributeName: string, context?: RecordLabelContext | null): string {
  const fallback = humanizeAttributeName(attributeName);
  if (!context) {
    return fallback;
  }
  const text = context.labels.translated({ kind: 'attribute', ckTypeId: context.ckRecordId, attributeName });
  return text && text !== humanize(attributeName) ? text : fallback;
}

/**
 * Enum options of a record sub-field with their CK labels (AB#6082 M7), like the normal enum fields:
 * the System CK label, else the humanized value name (`RESOLVE_FAILED` → "Resolve failed"), never the
 * raw constant. A relabelled option keeps the CK value name in `value` (tooltip, name matching).
 */
export function recordEnumOptions(
  options: readonly RecordEnumOption[] | undefined,
  attributeName: string,
  context?: RecordLabelContext | null,
): RecordEnumOption[] {
  if (!context) {
    return [...(options ?? [])];
  }
  return (options ?? []).map(o => {
    const value = o.value ?? o.name;
    const name = context.labels.enumValue(context.ckRecordId, attributeName, value);
    return name === value ? { key: o.key, name } : { key: o.key, name, value };
  });
}

/**
 * Builds the sub-field models of a record. Record sub-fields are **always optional** in the UI:
 * the CK API reports `isOptional: false` for every record attribute (backend defect), so no
 * "required" state is derived from it; the server still enforces mandatory attributes.
 * With `labels` (AB#6082 M7) labels and enum options show the CK labels of the current language.
 */
export function buildRecordFieldModels(attributes: CkAttributeInfo[], labels?: RecordLabelContext | null): RecordFieldModel[] {
  return attributes.map(a => {
    const editor = recordFieldEditor(a.valueType);
    return {
      attributeName: a.attributeName,
      valueType: a.valueType,
      label: recordAttributeLabel(a.attributeName, labels),
      description: a.description ?? null,
      editor,
      readOnly: editor === 'nested' || editor === 'unsupported',
      enumOptions: editor === 'enum' ? recordEnumOptions(a.enumOptions, a.attributeName, labels) : undefined,
      numericChips: editor === 'chips' && NUMERIC_ARRAYS.has((a.valueType ?? '').toUpperCase())
    };
  });
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Converts a stored row value into the control value of its editor. */
export function toControlValue(field: RecordFieldModel, value: unknown): unknown {
  if (field.editor === 'secret') {
    // Never prefilled: a stored secret is a state object; a value typed earlier in this session
    // (not saved yet) is shown again so the row can still be corrected.
    return typeof value === 'string' ? value : null;
  }
  if (value === undefined || value === null) {
    return field.editor === 'chips' ? [] : null;
  }
  switch (field.editor) {
    case 'datetime': {
      if (value instanceof Date) {
        return value;
      }
      const date = new Date(String(value));
      return isNaN(date.getTime()) ? null : date;
    }
    case 'enum': {
      if (typeof value === 'number') {
        return value;
      }
      const byName = findEnumOption(field.enumOptions, String(value));
      if (byName) {
        return byName.key;
      }
      const key = Number(value);
      return isNaN(key) ? null : key;
    }
    case 'chips':
      return Array.isArray(value) ? value.map(v => String(v)) : [String(value)];
    case 'number': {
      const n = typeof value === 'number' ? value : Number(value);
      return isNaN(n) ? null : n;
    }
    case 'toggle':
      return value === true || value === 'true';
    default:
      return value;
  }
}

/** Converts a control value back into the flat form-dict value (value-mapper form shape); `undefined` drops the key. */
export function fromControlValue(field: RecordFieldModel, value: unknown): unknown {
  if (isEmpty(value)) {
    return undefined;
  }
  switch (field.editor) {
    case 'datetime':
      // The form shape of a date is a `Date` (value mapper); it becomes ISO on the wire.
      return value;
    case 'chips':
      return field.numericChips
        ? (value as unknown[]).map(v => Number(v)).filter(v => !isNaN(v))
        : (value as unknown[]).map(v => String(v));
    case 'text':
      return String(value);
    default:
      return value;
  }
}

/**
 * Builds the resulting row: values of read-only sub-fields and of keys the record model does not
 * know are kept verbatim; editable sub-fields are taken from the form, empty ones are removed.
 */
export function buildRow(
  fields: RecordFieldModel[],
  original: Record<string, unknown> | null | undefined,
  formValue: Record<string, unknown>
): Record<string, unknown> {
  const row: Record<string, unknown> = { ...(original ?? {}) };
  for (const field of fields) {
    if (field.readOnly) {
      continue;
    }
    if (field.editor === 'secret') {
      // A typed value replaces the member; empty keeps the stored state (carried over on save).
      const typed = formValue[field.attributeName];
      if (typeof typed === 'string' && typed.length > 0) {
        row[field.attributeName] = typed;
      } else if (typeof row[field.attributeName] === 'string') {
        delete row[field.attributeName];
      }
      continue;
    }
    const value = fromControlValue(field, formValue[field.attributeName]);
    if (value === undefined) {
      delete row[field.attributeName];
    } else {
      row[field.attributeName] = value;
    }
  }
  return row;
}

/** The stored state of a SECRET member value (`null` for a typed, unsaved string). */
export function recordSecretState(value: unknown): SecretState | null {
  if (typeof value === 'string' && value.length > 0) {
    return null;
  }
  return toSecretState(isSecretStateObject(value) ? value : null);
}

/**
 * Cell / badge text of a SECRET member: the shared status wording for a stored value, `newValue`
 * for a typed, unsaved value — never the value itself.
 */
export function formatRecordSecretCell(
  value: unknown,
  labels: SecretStatusLabels,
  newValue: string,
  formatDate?: (date: Date) => string,
): string {
  const state = recordSecretState(value);
  return state ? formatSecretStatus(state, formatDate, labels) : newValue;
}

/** The enum option of a stored value name: the CK value name (`value`) or the shown name, case-insensitive. */
function findEnumOption(options: readonly RecordEnumOption[] | undefined, text: string): RecordEnumOption | undefined {
  const wanted = text.toLowerCase();
  return options?.find(o => (o.value ?? o.name).toLowerCase() === wanted) ?? options?.find(o => o.name.toLowerCase() === wanted);
}

/** The enum option a stored cell value (numeric key or value name) stands for. */
function enumOptionOf(value: unknown, enumOptions: readonly RecordEnumOption[] | undefined): RecordEnumOption | undefined {
  if (!enumOptions) {
    return undefined;
  }
  if (typeof value === 'number') {
    return enumOptions.find(o => o.key === value);
  }
  return typeof value === 'string' && value !== '' ? findEnumOption(enumOptions, value) : undefined;
}

/** Short, single-line text of a cell value for the records grid and read-only displays. */
export function formatRecordCell(value: unknown, enumOptions?: readonly RecordEnumOption[]): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (enumOptions && typeof value === 'number') {
    return enumOptions.find(o => o.key === value)?.name ?? String(value);
  }
  if (enumOptions && typeof value === 'string') {
    // A value stored by name shows the option's label, like a numeric key (AB#6082 M7).
    return enumOptionOf(value, enumOptions)?.name ?? value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    if (value.some(v => v !== null && typeof v === 'object')) {
      return `[${value.length}]`;
    }
    return value.join(', ');
  }
  if (typeof value === 'object') {
    return '{…}';
  }
  return String(value);
}

/**
 * Tooltip of an enum cell (AB#6082 M7): the CK value name behind a relabelled option, as the normal enum
 * fields show it; `null` when the cell shows the value name itself or is no enum value.
 */
export function recordCellTitle(value: unknown, enumOptions?: readonly RecordEnumOption[]): string | null {
  return enumOptionOf(value, enumOptions)?.value ?? null;
}
