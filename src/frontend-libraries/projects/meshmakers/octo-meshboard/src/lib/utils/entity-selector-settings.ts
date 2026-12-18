import { EntitySelectorConfig } from '../models/meshboard.models';

/**
 * The stored settings of a selector as one comparable text: every field except the transient pick
 * (`selectedRtId`, `selectedDisplayName`), with object keys sorted and `undefined` left out, so two configs that
 * differ only in key order or in an absent versus `undefined` field give the same text.
 */
export function selectorSettingsKey(selector: EntitySelectorConfig): string {
  const { selectedRtId: _rtId, selectedDisplayName: _name, ...settings } = selector;
  return JSON.stringify(sortKeys(settings));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(record).sort().filter(key => record[key] !== undefined).map(key => [key, sortKeys(record[key])])
  );
}
