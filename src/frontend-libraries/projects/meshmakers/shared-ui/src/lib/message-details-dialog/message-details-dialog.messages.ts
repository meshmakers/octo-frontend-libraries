/**
 * Texts of the message details window (`MessageDetailsDialogService.showDetailsDialog`, opened e.g.
 * by the "show details" button of an error toast). A host sets `MessageDetailsDialogService.defaultMessages`
 * — plain, or with getters over its current translation (`liveMessages(MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS, t)`);
 * the window reads them when it opens, so a window opened after a language switch shows the new
 * language. Members without a text keep the English defaults. Translations:
 * `shared-ui/i18n/<lang>.json` under `MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.*`.
 */
export interface MessageDetailsDialogMessages {
  copyToClipboard: string;
  close: string;
  closeTitle: string;
  minimizeTitle: string;
  maximizeTitle: string;
  restoreTitle: string;
}

export const DEFAULT_MESSAGE_DETAILS_DIALOG_MESSAGES: MessageDetailsDialogMessages = {
  copyToClipboard: 'Copy to Clipboard',
  close: 'Close',
  closeTitle: 'Close',
  minimizeTitle: 'Minimize',
  maximizeTitle: 'Maximize',
  restoreTitle: 'Restore',
};

/** Translation keys of {@link MessageDetailsDialogMessages} (`MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.*`). */
export const MESSAGE_DETAILS_DIALOG_MESSAGE_KEYS: Readonly<Record<keyof MessageDetailsDialogMessages, string>> = {
  copyToClipboard: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.copyToClipboard',
  close: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.close',
  closeTitle: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.closeTitle',
  minimizeTitle: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.minimizeTitle',
  maximizeTitle: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.maximizeTitle',
  restoreTitle: 'MM.SHARED_UI.MESSAGE_DETAILS_DIALOG.restoreTitle',
};
