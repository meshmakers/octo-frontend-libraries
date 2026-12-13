/**
 * Texts of the {@link ImportStrategyDialogComponent}. A host app passes a partial object (e.g. its
 * translations) to `ImportStrategyDialogService.showImportStrategyDialog(…, messages)` or sets
 * `ImportStrategyDialogService.defaultMessages`; every member it leaves out keeps the English
 * default. `selectStrategy` is the prompt shown when the caller passes no `message`.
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
