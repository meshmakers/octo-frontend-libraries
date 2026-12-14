// Re-export from octo-services (moved there for reuse by octo-ui)
export {
  RuntimeEntitySelectDataSource,
  RuntimeEntityDialogDataSource
} from '@meshmakers/octo-services';
export type { RuntimeEntityItem, RuntimeEntityDialogColumnTexts } from '@meshmakers/octo-services';

/** Translation area of the entity search dialog's column headers: keys `MM.OCTO_MESHBOARD.RUNTIME_ENTITY_DIALOG_COLUMNS.<member>`. */
export const RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA = 'RUNTIME_ENTITY_DIALOG_COLUMNS';
/**
 * English column headers of the entity search dialog (mirrored in i18n/en.json). Callers pass the
 * translated table as a function to `RuntimeEntityDialogDataSource`, so the headers follow the host language.
 */
export const DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES = {
  name: 'Name',
  description: 'Description',
  rtId: 'RT-ID',
  ckType: 'CK Type',
};

/**
 * Persistent query item for selection in config dialogs.
 *
 * Two CK-type fields are exposed because they mean different things:
 * - `ckTypeId`      — the persistent-query entity's own CK type (e.g.
 *                     `RtSimpleSdQuery`, `RtSimpleRtQuery`). This carries
 *                     the family marker used for runtime/stream-data
 *                     classification.
 * - `queryCkTypeId` — the CK type the query queries against (e.g.
 *                     `Basic.Energy/EnergyMeasurement`). Useful as a label
 *                     in pickers; NEVER use for family classification.
 */
export interface PersistentQueryItem {
  rtId: string;
  name: string;
  description?: string | null;
  ckTypeId?: string | null;
  queryCkTypeId?: string | null;
}

/**
 * Column info derived from query execution.
 *
 * `attributePath` is the verbatim engine-emitted column key — wire-form with function
 * suffix for aggregation columns (e.g. `meterreading_count`, `quantity_sum`), wire-form
 * without suffix for grouping columns (e.g. `operatingstatus`), or the original CK path
 * for simple-query columns. Picker UIs use it as both the displayed label and the stored
 * config value so MIN/MAX of the same source path produce two distinct entries instead
 * of two indistinguishable duplicates.
 */
export interface QueryColumnItem {
  attributePath: string;
  attributeValueType: string;
  aggregationType?: string | null;
}

/**
 * Category value item for grouped aggregation
 */
export interface CategoryValueItem {
  value: string;
  displayValue: string;
}
