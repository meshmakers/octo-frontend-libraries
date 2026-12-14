import { Signal, computed } from '@angular/core';
import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';

/**
 * Namespace of every translation key of `@meshmakers/octo-meshboard` (`octo-meshboard/i18n/*.json`).
 * A host that translates the MeshBoard answers these keys through the shared-ui hook `MM_TRANSLATE`
 * (the Refinery Studio loads the package's `i18n/<lang>.json`); a host without it keeps the English
 * defaults of the `DEFAULT_*_MESSAGES` tables.
 */
export const MESHBOARD_I18N_PREFIX = 'MM.OCTO_MESHBOARD';

/** A text table of one component area: member name -> English default. */
export type MeshBoardTextTable = object;

/** The translation key of a text member of an area, e.g. `MM.OCTO_MESHBOARD.MESSAGES.loading`. */
export function meshBoardTextKey(area: string, member: string): string {
  return `${MESHBOARD_I18N_PREFIX}.${area}.${member}`;
}

/**
 * The texts of an area in the host's language: every string member of `defaults` is looked up
 * through `MM_TRANSLATE` under {@link meshBoardTextKey}; a member the host does not translate keeps
 * its English default. Placeholders keep the `{name}` form of `formatMeshBoardMessage`. Non-string
 * members pass through unchanged.
 */
export function translateMeshBoardTexts<T extends MeshBoardTextTable>(t: MmTranslate, area: string, defaults: T): T {
  const out = { ...defaults } as unknown as Record<string, unknown>;
  for (const [member, value] of Object.entries(defaults)) {
    if (typeof value === 'string') {
      out[member] = t(meshBoardTextKey(area, member), null, value);
    }
  }
  return out as unknown as T;
}

/**
 * The texts of an area as a signal (injection context only). Order: `overrides()` (e.g. a `messages`
 * input) win, then the host's translation (`MM_TRANSLATE`), then the English defaults. The signal reads
 * `MM_LANGUAGE`, so templates and `computed()`s that read it follow a language switch without a reload.
 *
 * ```ts
 * protected readonly texts = injectMeshBoardTexts(MY_AREA, DEFAULT_MY_AREA_MESSAGES);
 * // template: {{ texts().title }}
 * ```
 */
export function injectMeshBoardTexts<T extends MeshBoardTextTable>(
  area: string,
  defaults: T,
  overrides?: () => Partial<T> | null | undefined,
): Signal<T> {
  const t = injectMmT();
  return computed(() => ({ ...translateMeshBoardTexts(t, area, defaults), ...withoutUndefined(overrides?.()) }));
}

/**
 * A counted text of a table: the member `<base>One` for 1, else `<base>Other`, with `{count}` filled in.
 * Both members must exist in the table (German and English plurals differ).
 */
export function meshBoardCountText(texts: object, base: string, count: number, values: Readonly<Record<string, string | number>> = {}): string {
  const table = texts as Record<string, unknown>;
  const text = table[count === 1 ? `${base}One` : `${base}Other`];
  const template = typeof text === 'string' ? text : '';
  const all: Record<string, string | number> = { count, ...values };
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(all, key) ? String(all[key]) : match);
}

/** One part of a sentence with embedded markup: plain text, or the slot of a placeholder the template renders. */
export interface MeshBoardTextPart {
  /** Plain text of the part (empty for a slot) */
  text: string;
  /** Name of the placeholder the template renders itself (code, link, strong), unset for plain text */
  slot?: string;
}

/**
 * Splits a whole translated sentence at the placeholders named in `slots`, so the template renders
 * markup (`<code>`, a link, `<strong>`) for them without `innerHTML` and the word order stays the
 * translator's. Every other `{name}` placeholder is filled from `values` (an unknown one stays as is).
 *
 * ```ts
 * meshBoardTextParts('Go to the {link} page', ['link'])
 * // three parts: the text before, the 'link' slot, the text after
 * ```
 * ```html
 * @for (part of parts(); track $index) {
 *   @if (part.slot === 'link') {<a routerLink="…">…</a>} @else {<ng-container>{{ part.text }}</ng-container>}
 * }
 * ```
 */
export function meshBoardTextParts(
  text: string,
  slots: readonly string[],
  values: Readonly<Record<string, string | number>> = {}
): MeshBoardTextPart[] {
  const parts: MeshBoardTextPart[] = [];
  let current = '';
  let last = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    const key = match[1];
    current += text.slice(last, match.index);
    last = (match.index ?? 0) + match[0].length;
    if (slots.includes(key)) {
      if (current) {
        parts.push({ text: current });
      }
      current = '';
      parts.push({ text: '', slot: key });
    } else {
      current += Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match[0];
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
