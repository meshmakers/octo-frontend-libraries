/**
 * Translatable messages for PropertyGridComponent and its value display / record detail dialog.
 *
 * Translation keys: `MM.OCTO_UI.PROPERTY_GRID.<member>` (`octo-ui/i18n/*.json`). Order: the
 * `messages` input of `mm-property-grid` wins, then the host's translation, then the English
 * defaults below. Members added after the first five are optional so that complete message objects
 * of older hosts keep compiling. `{name}` placeholders are filled by the components.
 */
export interface PropertyGridMessages {
  /** Placeholder for the search input. Default: "Search attributes..." */
  searchPlaceholder: string;
  /** Title of the Property column. Default: "Property" */
  columnPropertyTitle: string;
  /** Title of the Value column. Default: "Value" */
  columnValueTitle: string;
  /** Title of the Type column. Default: "Type" */
  columnTypeTitle: string;
  /** Tooltip on the read-only lock icon. Default: "Read-only" */
  readOnlyTooltip: string;

  // --- Value display ---
  showDetails?: string;
  download?: string;
  downloadFile?: string;
  /** `{count}` = number of records (exactly one). */
  recordCountOne?: string;
  /** `{count}` = number of records. */
  recordCountMany?: string;
  /** `{count}` = number of attributes of a record (exactly one). */
  recordAttributesOne?: string;
  /** `{count}` = number of attributes of a record. */
  recordAttributesMany?: string;
  /** `{count}` = number of properties of an object (exactly one). */
  objectPropertiesOne?: string;
  /** `{count}` = number of properties of an object. */
  objectPropertiesMany?: string;
  complexObject?: string;
  arrayOfComplexObjects?: string;
  arrayOfStrings?: string;
  arrayOfNumbers?: string;
  binaryData?: string;
  /** `{type}` = attribute value type. */
  typeDescription?: string;
  secretSet?: string;
  /** `{setAt}` = formatted timestamp. */
  secretSetAt?: string;
  secretNotSet?: string;
  secretKeyMissing?: string;

  // --- Record detail dialog ---
  expandAll?: string;
  collapseAll?: string;
  searchRecordsPlaceholder?: string;
  search?: string;
  clearSearch?: string;
  /** `{visible}` of `{total}` records match the search. */
  matchCount?: string;
  /** `{term}` = search term. */
  noRecordsMatch?: string;
  /** Property count in the header of a record of the dialog; `{count}` = number of properties (exactly one). */
  recordPropertiesOne?: string;
  /** Property count in the header of a record of the dialog; `{count}` = number of properties. */
  recordPropertiesMany?: string;

  // --- System properties (property converter) ---
  recordIdName?: string;
  recordIdDescription?: string;
  runtimeIdName?: string;
  runtimeIdDescription?: string;
  typeIdName?: string;
  typeIdDescription?: string;
  createdName?: string;
  createdDescription?: string;
  modifiedName?: string;
  modifiedDescription?: string;
  wellKnownNameName?: string;
  wellKnownNameDescription?: string;
  /** `{key}` = property key. */
  propertyDescription?: string;
  /** `{name}` = attribute name. */
  attributeDescription?: string;
  /** `{name}` = attribute name. */
  secretAttributeDescription?: string;
}

export const DEFAULT_PROPERTY_GRID_MESSAGES: Required<PropertyGridMessages> = {
  searchPlaceholder: 'Search attributes...',
  columnPropertyTitle: 'Property',
  columnValueTitle: 'Value',
  columnTypeTitle: 'Type',
  readOnlyTooltip: 'Read-only',

  showDetails: 'Show details',
  download: 'Download',
  downloadFile: 'Download file',
  recordCountOne: '{count} record',
  recordCountMany: '{count} records',
  recordAttributesOne: 'Record ({count} attribute)',
  recordAttributesMany: 'Record ({count} attributes)',
  objectPropertiesOne: 'Object with {count} property',
  objectPropertiesMany: 'Object with {count} properties',
  complexObject: 'Complex object',
  arrayOfComplexObjects: 'Array of complex objects',
  arrayOfStrings: 'Array of strings',
  arrayOfNumbers: 'Array of numbers',
  binaryData: 'Binary data',
  typeDescription: 'Type: {type}',
  secretSet: 'Set',
  secretSetAt: 'Set · set at {setAt}',
  secretNotSet: 'Not set',
  secretKeyMissing: 'Key missing — re-enter',

  expandAll: 'Expand All',
  collapseAll: 'Collapse All',
  searchRecordsPlaceholder: 'Search records, keys, values…',
  search: 'Search',
  clearSearch: 'Clear search',
  matchCount: '{visible} of {total}',
  noRecordsMatch: 'No records match "{term}".',
  recordPropertiesOne: '{count} property',
  recordPropertiesMany: '{count} properties',

  recordIdName: 'Record ID',
  recordIdDescription: 'Construction kit record identifier',
  runtimeIdName: 'Runtime ID',
  runtimeIdDescription: 'Unique runtime identifier',
  typeIdName: 'Type ID',
  typeIdDescription: 'Construction kit type identifier',
  createdName: 'Created',
  createdDescription: 'Creation date and time',
  modifiedName: 'Modified',
  modifiedDescription: 'Last modification date and time',
  wellKnownNameName: 'Well Known Name',
  wellKnownNameDescription: 'Well-known name for the entity',
  propertyDescription: 'Property: {key}',
  attributeDescription: 'Attribute: {name}',
  secretAttributeDescription: 'Attribute: {name} (secret, write-only)',
};

/** Translation area of {@link PropertyGridMessages}. */
export const PROPERTY_GRID_I18N_AREA = 'PROPERTY_GRID';
