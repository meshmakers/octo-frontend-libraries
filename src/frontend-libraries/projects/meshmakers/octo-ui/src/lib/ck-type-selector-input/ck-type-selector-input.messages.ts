export interface CkTypeSelectorInputMessages {
  placeholder: string;
  /** `{0}` is replaced with the current search value. */
  noTypesFound: string;
  /** `{0}` is replaced with the minimum search length. */
  minCharactersHint: string;
  advancedSearchLabel: string;
  defaultDialogTitle: string;
  /** Shown instead of the list when the type query failed. `{0}` is replaced with the error message. */
  loadError: string;
}

/** Translation area: `MM.OCTO_UI.CK_TYPE_SELECTOR_INPUT.<member>` (`octo-ui/i18n/*.json`). */
export const CK_TYPE_SELECTOR_INPUT_I18N_AREA = 'CK_TYPE_SELECTOR_INPUT';

export const DEFAULT_CK_TYPE_SELECTOR_INPUT_MESSAGES: CkTypeSelectorInputMessages = {
  placeholder: 'Select a CK type...',
  noTypesFound: 'No types found for "{0}"',
  minCharactersHint: 'Type at least {0} characters to search...',
  advancedSearchLabel: 'Advanced Search...',
  defaultDialogTitle: 'Select Construction Kit Type',
  loadError: 'The types could not be loaded: {0}',
};
