import type { ShellMessages } from '@meshmakers/shared-ui/shell';

/**
 * Translation keys of the shell texts (`@meshmakers/shared-ui/shell`), the key set of the
 * Meshmakers App. Left out on purpose: the mode switch, the density and the environment chip
 * (the app has none of them) and the greeting (no home page).
 */
export const SHELL_MESSAGE_KEYS = {
  opensInNewTab: 'SHELL.MESSAGES.OPENS_IN_NEW_TAB',
  railLabel: 'SHELL.MESSAGES.RAIL_LABEL',
  navBadge: 'SHELL.MESSAGES.NAV_BADGE',
  navItemWithBadge: 'SHELL.MESSAGES.NAV_ITEM_WITH_BADGE',
  backTo: 'SHELL.MESSAGES.BACK_TO',
  statusChips: 'SHELL.MESSAGES.STATUS_CHIPS',
  areaPages: 'SHELL.MESSAGES.AREA_PAGES',
  areaCategories: 'SHELL.MESSAGES.AREA_CATEGORIES',
  allOfArea: 'SHELL.MESSAGES.ALL_OF_AREA',
  searchAriaLabel: 'SHELL.MESSAGES.SEARCH_ARIA_LABEL',
  search: 'SHELL.MESSAGES.SEARCH',
  assistant: 'SHELL.MESSAGES.ASSISTANT',
  signIn: 'SHELL.MESSAGES.SIGN_IN',
  signOut: 'SHELL.MESSAGES.SIGN_OUT',
  accountAndPreferences: 'SHELL.MESSAGES.ACCOUNT_AND_PREFERENCES',
  accountAndPreferencesOf: 'SHELL.MESSAGES.ACCOUNT_AND_PREFERENCES_OF',
  theme: 'SHELL.MESSAGES.THEME',
  themeSystem: 'SHELL.MESSAGES.THEME_SYSTEM',
  themeLight: 'SHELL.MESSAGES.THEME_LIGHT',
  themeDark: 'SHELL.MESSAGES.THEME_DARK',
  language: 'SHELL.MESSAGES.LANGUAGE',
  manageProfile: 'SHELL.MESSAGES.MANAGE_PROFILE',
  version: 'SHELL.MESSAGES.VERSION',
  tenant: 'SHELL.MESSAGES.TENANT',
  controlKey: 'SHELL.MESSAGES.CONTROL_KEY',
} as const satisfies Partial<Record<keyof ShellMessages, string>>;
