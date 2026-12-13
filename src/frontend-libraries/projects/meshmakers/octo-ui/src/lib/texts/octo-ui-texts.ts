import { Signal, computed } from '@angular/core';
import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';

/** Namespace of every translation key of `@meshmakers/octo-ui` (`octo-ui/i18n/*.json`). */
export const OCTO_UI_I18N_PREFIX = 'MM.OCTO_UI';

/** A text table of one component area: member name → English default. */
export type OctoUiTextTable = object;

/** The translation key of a text member of an area, e.g. `MM.OCTO_UI.PROPERTY_GRID.columnValueTitle`. */
export function octoUiTextKey(area: string, member: string): string {
  return `${OCTO_UI_I18N_PREFIX}.${area}.${member}`;
}

/**
 * The texts of an area in the host's language: every string member of `defaults` is looked up
 * through the shared-ui translation hook (`MM_TRANSLATE`) under {@link octoUiTextKey}; a member the
 * host does not translate keeps its English default. Placeholders stay in the `{name}` form of
 * {@link formatOctoUiText}. Non-string members pass through unchanged.
 */
export function translateOctoUiTexts<T extends OctoUiTextTable>(t: MmTranslate, area: string, defaults: T): T {
  const out = { ...defaults } as unknown as Record<string, unknown>;
  for (const [member, value] of Object.entries(defaults)) {
    if (typeof value === 'string') {
      out[member] = t(octoUiTextKey(area, member), null, value);
    }
  }
  return out as unknown as T;
}

/**
 * The texts of an area as a signal (injection context only). Order: host overrides (`overrides()`,
 * e.g. a `messages` input) win, then the host's translation (`MM_TRANSLATE`), then the English
 * defaults. The signal reads `MM_LANGUAGE`, so templates and `computed()`s that read it follow a
 * language switch without a reload.
 */
export function injectOctoUiTexts<T extends OctoUiTextTable>(
  area: string,
  defaults: T,
  overrides?: () => Partial<T> | null | undefined,
): Signal<T> {
  const t = injectMmT();
  return computed(() => ({ ...translateOctoUiTexts(t, area, defaults), ...withoutUndefined(overrides?.()) }));
}

/** Replaces `{key}` placeholders in a text with the given values; unknown keys stay. */
export function formatOctoUiText(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
}

function withoutUndefined<T extends object>(value: Partial<T> | null | undefined): Partial<T> {
  if (!value) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
