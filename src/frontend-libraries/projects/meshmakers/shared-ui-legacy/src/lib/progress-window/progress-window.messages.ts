import { InjectionToken } from '@angular/core';

/**
 * Texts of the legacy progress window (`ProgressWindowService`). The package has no translation
 * files: a host passes them per call (`ProgressWindowConfig.messages`) or app-wide through
 * {@link PROGRESS_WINDOW_MESSAGES} (plain, or with getters over its current translation). Members
 * left out, `undefined` or empty keep the English defaults; the per-call texts win over the token.
 */
export interface ProgressWindowMessages {
  /** The button that cancels the running operation. */
  cancel?: string;
}

/** English defaults of {@link ProgressWindowMessages}. */
export const DEFAULT_PROGRESS_WINDOW_MESSAGES: Required<ProgressWindowMessages> = {
  cancel: 'Cancel',
};

/** Optional app-wide texts of the progress window. */
export const PROGRESS_WINDOW_MESSAGES = new InjectionToken<ProgressWindowMessages>('PROGRESS_WINDOW_MESSAGES');

/** The texts in effect: `sources` in rising priority over the English defaults (reads getters now). */
export function resolveProgressWindowMessages(
  ...sources: (ProgressWindowMessages | null | undefined)[]
): Required<ProgressWindowMessages> {
  const out = { ...DEFAULT_PROGRESS_WINDOW_MESSAGES };
  for (const source of sources) {
    const cancel = source?.cancel;
    if (typeof cancel === 'string' && cancel.length > 0) {
      out.cancel = cancel;
    }
  }
  return out;
}
