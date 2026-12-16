/** Namespace of the copyable text's translation keys in `shared-ui/i18n/<lang>.json`. */
export const COPYABLE_TEXT_I18N_PREFIX = 'MM.SHARED_UI.COPYABLE_TEXT';

/**
 * English defaults of the texts of `mm-copyable-text` (mirrored in `shared-ui/i18n/en.json` under
 * `MM.SHARED_UI.COPYABLE_TEXT.*`, AB#6082). `copied` names the copied value with `{{ label }}`;
 * `defaultLabel` is that name when the host sets neither `copyLabel` nor `label`.
 */
export const DEFAULT_COPYABLE_TEXT_MESSAGES = {
  copyToClipboard: 'Copy to clipboard',
  copied: '{{ label }} copied to clipboard',
  copyFailed: 'Failed to copy to clipboard',
  defaultLabel: 'Value',
};

/** The texts of `mm-copyable-text`. */
export type CopyableTextMessages = { [K in keyof typeof DEFAULT_COPYABLE_TEXT_MESSAGES]: string };
