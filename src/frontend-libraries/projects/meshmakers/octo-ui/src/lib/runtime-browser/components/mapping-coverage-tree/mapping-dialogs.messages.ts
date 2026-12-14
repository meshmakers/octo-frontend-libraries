/**
 * Texts of the data point mapping dialogs (edit one mapping, map many sources at once).
 *
 * Translation keys: `MM.OCTO_UI.MAPPING_DIALOGS.<member>` (`octo-ui/i18n/*.json`). The host's
 * translation wins over the English defaults below; `{name}` placeholders are filled by the
 * components with `formatOctoUiText`.
 */
export const MAPPING_DIALOGS_I18N_AREA = 'MAPPING_DIALOGS';

export const DEFAULT_MAPPING_DIALOGS_MESSAGES = {
  editTitle: 'Edit Mapping',
  /** `{count}` = number of selected sources. */
  bulkTitle: 'Map {count} sources',
  name: 'Name',
  namePlaceholder: 'Mapping name',
  generateName: 'Generate name from source + target',
  enabled: 'Enabled',
  disabledHint: 'Mapping is disabled — it will be skipped by data acquisition.',
  sourceEntity: 'Source Entity',
  sources: 'Sources',
  /** `{count}` = number of selected sources. */
  sourcesSelected: '{count} entities selected',
  change: 'Change…',
  select: 'Select…',
  noSourceLinked: 'No source entity linked.',
  sourceDataPoint: 'Source Data Point',
  /** `{states}`, `{dataPoints}` and `{currentValue}` are the technical names, shown as code. */
  sourceDataPointHint: 'Data points exposed by the source entity\'s {states} / {dataPoints} array, with {currentValue} as the default for single-state controls. Free text allowed.',
  pickSourceFirstHint: 'Pick a source entity above to load its available data points.',
  bulkSourceDataPointHint: 'Applied to every selected source. Options come from the first selected entity\'s data points; free text is allowed.',
  mappingExpression: 'Mapping Expression',
  expressionPlaceholder: 'e.g. value, value / 100, value > 50 ? 1 : 0',
  /** `{value}` = the technical variable name `value`, shown as code. */
  expressionHint: 'Optional. mXparser expression. {value} = raw source value.',
  preview: 'Preview:',
  /** `{name}` = name of the first selected source. */
  previewOf: 'Preview ({name}):',
  passThrough: '(pass-through)',
  noEvaluator: '(no evaluator available)',
  targetEntity: 'Target Entity',
  noTargetLinked: 'No target entity linked.',
  bulkTargetHint: 'All created mappings point to this one entity.',
  targetAttributePath: 'Target Attribute Path',
  loading: 'loading…',
  targetAttributePlaceholder: 'e.g. Temperature, CO2Level',
  browseAttributes: 'Browse all attributes (incl. navigation properties)',
  /** `{type}` = CK type of the target, shown as code. */
  directAttributesHint: 'Direct attributes on {type}. Click the browse button for navigation properties or to escape autocomplete.',
  pickTargetFirstHint: 'Pick a target entity above to see available attribute paths.',
  cancel: 'Cancel',
  save: 'Save',
  /** `{count}` = number of mappings to create. */
  createMappings: 'Create {count} mappings',
  selectSourceEntityTitle: 'Select Source Entity',
  selectTargetEntityTitle: 'Select Target Entity',
  selectTargetAttributeTitle: 'Select Target Attribute Path',
};

export type MappingDialogsMessages = typeof DEFAULT_MAPPING_DIALOGS_MESSAGES;

/** Technical names the dialog hints show as code (values of the `{states}`, `{value}`, … placeholders). */
export const MAPPING_DIALOG_CODE_NAMES: Readonly<Record<string, string>> = {
  states: 'States',
  dataPoints: 'DataPoints',
  currentValue: 'currentValue',
  value: 'value',
};
