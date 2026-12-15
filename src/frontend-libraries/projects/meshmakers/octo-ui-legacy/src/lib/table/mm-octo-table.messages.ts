import { InjectionToken } from '@angular/core';

/**
 * Texts of `mm-octo-table` (legacy). The package has no translation files: a host translates them
 * through the component's `messages` input or app-wide through {@link MM_OCTO_TABLE_MESSAGES}
 * (plain, or with getters over its current translation). Members left out, `undefined` or empty
 * keep the English defaults; the input wins over the token.
 */
export interface MmOctoTableMessages {
  /** Label of the search field in the toolbar. */
  search?: string;
  /** Header of the action column. */
  actions?: string;
  /** Accessible name of the row's options menu button. */
  options?: string;
}

/** English defaults of {@link MmOctoTableMessages}. */
export const DEFAULT_MM_OCTO_TABLE_MESSAGES: Required<MmOctoTableMessages> = {
  search: 'Search',
  actions: 'Actions',
  options: 'Options',
};

/** Optional app-wide texts of every `mm-octo-table`. */
export const MM_OCTO_TABLE_MESSAGES = new InjectionToken<MmOctoTableMessages>('MM_OCTO_TABLE_MESSAGES');

/** The texts in effect: `sources` in rising priority over the English defaults (reads getters now). */
export function resolveMmOctoTableMessages(
  ...sources: (MmOctoTableMessages | null | undefined)[]
): Required<MmOctoTableMessages> {
  const out = { ...DEFAULT_MM_OCTO_TABLE_MESSAGES };
  for (const source of sources) {
    if (!source) {
      continue;
    }
    for (const member of Object.keys(DEFAULT_MM_OCTO_TABLE_MESSAGES) as (keyof MmOctoTableMessages)[]) {
      const value = source[member];
      if (typeof value === 'string' && value.length > 0) {
        out[member] = value;
      }
    }
  }
  return out;
}
