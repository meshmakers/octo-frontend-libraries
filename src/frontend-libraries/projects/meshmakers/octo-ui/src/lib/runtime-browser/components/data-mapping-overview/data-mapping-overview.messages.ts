/**
 * Texts of the data point mapping overview (summary bar, grid, detail panel, validation messages).
 *
 * Translation keys: `MM.OCTO_UI.DATA_MAPPING_OVERVIEW.<member>` (`octo-ui/i18n/*.json`). The host's
 * translation wins over the English defaults below; `{name}` placeholders are filled by the
 * component with `formatOctoUiText`.
 */
export const DATA_MAPPING_OVERVIEW_I18N_AREA = 'DATA_MAPPING_OVERVIEW';

export const DEFAULT_DATA_MAPPING_OVERVIEW_MESSAGES = {
  total: 'Total',
  valid: 'Valid',
  warnings: 'Warnings',
  errors: 'Errors',
  disabled: 'Disabled',
  refresh: 'Refresh',
  columnName: 'Mapping Name',
  columnSource: 'Source',
  columnSourceAttr: 'Source Attr',
  columnExpression: 'Expression',
  columnTarget: 'Target',
  columnTargetAttr: 'Target Attr',
  columnEnabled: 'Enabled',
  noTarget: '(no target)',
  deleteMapping: 'Delete mapping',
  /** `{name}` = mapping name. */
  deleteMappingAria: 'Delete mapping {name}',
  deleteMappingConfirmTitle: 'Delete mapping {name}?',
  deleteMappingConsequence: 'The data point mapping is erased. This cannot be undone.',
  detailsTitle: 'Mapping Details',
  sourceEntity: 'Source Entity',
  sourceAttribute: 'Source Attribute',
  defaultValue: '(default)',
  expression: 'Expression',
  noExpression: '(none — pass through)',
  targetEntity: 'Target Entity',
  noTargetConfigured: '(no target configured)',
  targetAttribute: 'Target Attribute',
  notSet: '(not set)',
  enabled: 'Enabled',
  yes: 'Yes',
  no: 'No',
  validation: 'Validation',
  loadingMappings: 'Loading mappings...',
  /** `{id}` = last characters of the mapping's runtime id. */
  mappingFallbackName: 'Mapping {id}',
  sourceMissing: 'No MapsFrom source entity configured',
  targetMissing: 'No MapsTo target entity configured',
  targetAttrMissing: 'TargetAttributePath is not set',
  duplicate: 'Duplicate mapping — same source and target attribute',
};

export type DataMappingOverviewMessages = typeof DEFAULT_DATA_MAPPING_OVERVIEW_MESSAGES;

/** Text member of a validation message code of the overview. */
export const DATA_MAPPING_VALIDATION_TEXT: Readonly<Record<string, keyof DataMappingOverviewMessages>> = {
  SOURCE_MISSING: 'sourceMissing',
  TARGET_MISSING: 'targetMissing',
  TARGET_ATTR_MISSING: 'targetAttrMissing',
  DUPLICATE: 'duplicate',
};
