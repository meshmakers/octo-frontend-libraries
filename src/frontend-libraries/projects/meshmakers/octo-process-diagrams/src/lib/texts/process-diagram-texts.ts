import { Signal, computed } from '@angular/core';
import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';

/**
 * Namespace of every translation key of `@meshmakers/octo-process-diagrams`
 * (`octo-process-diagrams/i18n/*.json`). A host that translates the process diagram designer, viewer and
 * symbol library pages answers these keys through the shared-ui hook `MM_TRANSLATE` (the Refinery Studio
 * loads the package's `i18n/<lang>.json`); a host without it keeps the English defaults of the
 * `DEFAULT_*_MESSAGES` tables.
 */
export const PROCESS_DIAGRAMS_I18N_PREFIX = 'MM.OCTO_PROCESS_DIAGRAMS';

/** A text table of one component area: member name -> English default. */
export type ProcessDiagramTextTable = object;

/** The translation key of a text member of an area, e.g. `<prefix>.PROPERTY_INSPECTOR.noSelection`. */
export function processDiagramTextKey(area: string, member: string): string {
  return `${PROCESS_DIAGRAMS_I18N_PREFIX}.${area}.${member}`;
}

/**
 * The texts of an area in the host's language: every string member of `defaults` is looked up through
 * `MM_TRANSLATE` under {@link processDiagramTextKey}; a member the host does not translate keeps its
 * English default. Placeholders keep the `{name}` form of {@link formatProcessDiagramText}. Non-string
 * members pass through unchanged.
 */
export function translateProcessDiagramTexts<T extends ProcessDiagramTextTable>(t: MmTranslate, area: string, defaults: T): T {
  const out = { ...defaults } as unknown as Record<string, unknown>;
  for (const [member, value] of Object.entries(defaults)) {
    if (typeof value === 'string') {
      out[member] = t(processDiagramTextKey(area, member), null, value);
    }
  }
  return out as unknown as T;
}

/**
 * The texts of an area as a signal (injection context only). Order: `overrides()` win, then the host's
 * translation (`MM_TRANSLATE`), then the English defaults. The signal reads `MM_LANGUAGE`, so templates and
 * `computed()`s that read it follow a language switch without a reload. Never store a value read from it
 * in a field: read the signal where the text is rendered.
 *
 * ```ts
 * protected readonly texts = injectProcessDiagramTexts(MY_AREA, DEFAULT_MY_AREA_MESSAGES);
 * // template: {{ texts().title }}
 * ```
 */
export function injectProcessDiagramTexts<T extends ProcessDiagramTextTable>(
  area: string,
  defaults: T,
  overrides?: () => Partial<T> | null | undefined,
): Signal<T> {
  const t = injectMmT();
  return computed(() => ({ ...translateProcessDiagramTexts(t, area, defaults), ...withoutUndefined(overrides?.()) }));
}

/**
 * Fills the `{name}` placeholders of a text from `values`; an unknown placeholder stays as written. A value is
 * not read again for placeholders.
 */
export function formatProcessDiagramText(text: string, values: Readonly<Record<string, string | number>> = {}): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
}

/**
 * A counted text of a table: the member `<base>One` for 1, else `<base>Other`, with `{count}` filled in.
 * Both members must exist in the table (German and English plurals differ).
 */
export function processDiagramCountText(texts: object, base: string, count: number, values: Readonly<Record<string, string | number>> = {}): string {
  const table = texts as Record<string, unknown>;
  const text = table[count === 1 ? `${base}One` : `${base}Other`];
  return formatProcessDiagramText(typeof text === 'string' ? text : '', { count, ...values });
}

/** One part of a sentence with embedded markup: plain text, or the slot of a placeholder the template renders. */
export interface ProcessDiagramTextPart {
  /** Plain text of the part (empty for a slot) */
  text: string;
  /** Name of the placeholder the template renders itself (e.g. `code`), unset for plain text */
  slot?: string;
}

/**
 * Splits a whole translated sentence at the placeholders named in `slots`, so the template renders markup
 * (`<code>`) for them without `innerHTML` and the word order stays the translator's. Other `{name}`
 * placeholders are filled from `values` (an unknown one stays as written).
 */
export function processDiagramTextParts(
  text: string,
  slots: readonly string[],
  values: Readonly<Record<string, string | number>> = {},
): ProcessDiagramTextPart[] {
  const parts: ProcessDiagramTextPart[] = [];
  let current = '';
  let last = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    current += text.slice(last, match.index);
    last = (match.index ?? 0) + match[0].length;
    if (slots.includes(match[1])) {
      if (current) {
        parts.push({ text: current });
      }
      current = '';
      parts.push({ text: '', slot: match[1] });
    } else {
      current += Object.prototype.hasOwnProperty.call(values, match[1]) ? String(values[match[1]]) : match[0];
    }
  }
  current += text.slice(last);
  if (current) {
    parts.push({ text: current });
  }
  return parts;
}

function withoutUndefined<T extends object>(value: Partial<T> | null | undefined): Partial<T> {
  if (!value) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
