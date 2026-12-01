/**
 * Languages of the demo / data app and the choice of the first one. Pure, so the rules are
 * unit-tested without DI.
 */

/** One entry of the avatar menu's language list (`ShellLanguage` of `@meshmakers/shared-ui/shell`). */
export interface AppLanguage {
  code: string;
  label: string;
}

/** The languages the app ships texts for, in menu order. English is the fallback. */
export const APP_LANGUAGES: readonly AppLanguage[] = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
];

export const DEFAULT_LANGUAGE = 'en';

/** localStorage key of the user's choice in the avatar menu. */
export const LANGUAGE_STORAGE_KEY = 'octo-data-app-language';

/** The supported language of a code like `de`, `de-AT` or `EN-us`; null when none matches. */
export function supportedLanguage(code: string | null | undefined): string | null {
  const base = (code ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return APP_LANGUAGES.some((l) => l.code === base) ? base : null;
}

/**
 * The language to start with: the stored choice, else the first browser language the app
 * supports, else English.
 */
export function initialLanguage(stored: string | null, browserLanguages: readonly string[]): string {
  const fromStorage = supportedLanguage(stored);
  if (fromStorage) {
    return fromStorage;
  }
  for (const language of browserLanguages) {
    const supported = supportedLanguage(language);
    if (supported) {
      return supported;
    }
  }
  return DEFAULT_LANGUAGE;
}
