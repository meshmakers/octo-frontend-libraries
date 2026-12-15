/**
 * Texts of the {@link ImportStrategyDialogComponent}. A host app passes a partial object (e.g. its
 * translations) to `ImportStrategyDialogService.showImportStrategyDialog(…, messages)` or sets
 * `ImportStrategyDialogService.defaultMessages`; every member it leaves out keeps the English
 * default. `selectStrategy` is the prompt shown when the caller passes no `message`.
 * `defaultMessages` may carry getters over the host's current translation
 * (`liveMessages(IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS, t)`): the dialog reads them while rendering,
 * so it follows a language switch. Translations: `shared-ui/i18n/<lang>.json` under
 * `MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.*`.
 */
export interface ImportStrategyDialogMessages {
  selectStrategy: string;
  insertOnly: string;
  insertOnlyDescription: string;
  upsert: string;
  upsertDescription: string;
  cancel: string;
  import: string;
}

export const DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES: ImportStrategyDialogMessages = {
  selectStrategy: 'Select an import strategy:',
  insertOnly: 'Insert Only',
  insertOnlyDescription: 'Only insert new entities. Fails if entities already exist.',
  upsert: 'Upsert (Recommended)',
  upsertDescription: 'Update existing entities and insert new ones.',
  cancel: 'Cancel',
  import: 'Import',
};

/** Translation keys of {@link ImportStrategyDialogMessages} (`MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.*`). */
export const IMPORT_STRATEGY_DIALOG_MESSAGE_KEYS: Readonly<Record<keyof ImportStrategyDialogMessages, string>> = {
  selectStrategy: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.selectStrategy',
  insertOnly: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.insertOnly',
  insertOnlyDescription: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.insertOnlyDescription',
  upsert: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.upsert',
  upsertDescription: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.upsertDescription',
  cancel: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.cancel',
  import: 'MM.SHARED_UI.IMPORT_STRATEGY_DIALOG.import',
};
