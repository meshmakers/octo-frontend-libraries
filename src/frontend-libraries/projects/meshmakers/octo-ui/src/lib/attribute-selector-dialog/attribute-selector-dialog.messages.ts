import { AttributeValueTypeDto } from '@meshmakers/octo-services';

/**
 * UI strings of `mm-attribute-selector-dialog` and `mm-attribute-sort-selector-dialog`.
 * Translation keys: `MM.OCTO_UI.ATTRIBUTE_SELECTOR.<member>` (`octo-ui/i18n/*.json`); a member the
 * host does not translate keeps the English default. `{name}` placeholders are filled by the dialogs.
 */
export interface AttributeSelectorMessages {
  dialogTitle: string;
  sortDialogTitle: string;
  searchPlaceholder: string;
  search: string;
  allTypes: string;
  includeNavigationProperties: string;
  maxDepth: string;
  depthPlaceholder: string;
  includeMultiAssociations: string;
  includeMultiAssociationsHint: string;
  availableAttributes: string;
  /** `{count}` = number of selected attributes. */
  selectedAttributes: string;
  /** `{count}` = number of selected attributes (sort dialog). */
  selectedCount: string;
  columnAttributePath: string;
  columnType: string;
  columnDescription: string;
  columnSort: string;
  addSelected: string;
  removeSelected: string;
  addAll: string;
  removeAll: string;
  moveUp: string;
  moveDown: string;
  editEntitySelector: string;
  entitySelectorFor: string;
  selectorByWellKnownName: string;
  selectorByRtId: string;
  selectorByAttributeValue: string;
  selectorAttributeName: string;
  selectorValue: string;
  apply: string;
  remove: string;
  close: string;
  cancel: string;
  ok: string;
  sortOrder: string;
  sortStandard: string;
  sortStandardHint: string;
  sortAscending: string;
  sortDescending: string;
  addWithSort: string;
}

export const DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES: AttributeSelectorMessages = {
  dialogTitle: 'Select Attributes',
  sortDialogTitle: 'Select Attributes with Sort Order',
  searchPlaceholder: 'Search path & description...',
  search: 'Search',
  allTypes: 'All Types',
  includeNavigationProperties: 'Include Navigation Properties',
  maxDepth: 'Max Depth',
  depthPlaceholder: 'Depth',
  includeMultiAssociations: 'Include Multi-Associations',
  includeMultiAssociationsHint:
    'Also offer value columns across inbound and to-many associations. Such a column resolves per row to the first matching entity; use the selector editor to pin an exact one.',
  availableAttributes: 'Available Attributes',
  selectedAttributes: 'Selected Attributes ({count})',
  selectedCount: 'Selected ({count})',
  columnAttributePath: 'Attribute Path',
  columnType: 'Type',
  columnDescription: 'Description',
  columnSort: 'Sort',
  addSelected: 'Add selected',
  removeSelected: 'Remove selected',
  addAll: 'Add all',
  removeAll: 'Remove all',
  moveUp: 'Move up',
  moveDown: 'Move down',
  editEntitySelector: 'Edit entity selector (pin the target entity)',
  entitySelectorFor: 'Entity selector for',
  selectorByWellKnownName: 'By wellKnownName',
  selectorByRtId: 'By rtId',
  selectorByAttributeValue: 'By attribute value',
  selectorAttributeName: 'Attribute name',
  selectorValue: 'Value',
  apply: 'Apply',
  remove: 'Remove',
  close: 'Close',
  cancel: 'Cancel',
  ok: 'OK',
  sortOrder: 'Sort Order',
  sortStandard: 'Standard',
  sortStandardHint: 'Standard (no sort)',
  sortAscending: 'Ascending',
  sortDescending: 'Descending',
  addWithSort: 'Add →',
};

/** Translation area of {@link AttributeSelectorMessages}. */
export const ATTRIBUTE_SELECTOR_I18N_AREA = 'ATTRIBUTE_SELECTOR';

/** An entry of the value type filter of the attribute dialogs. */
export interface ValueTypeFilterOption {
  text: string;
  value: AttributeValueTypeDto | null;
}

/**
 * The value type filter options: "all types" in the host's language, then the CK value type
 * names, which stay untranslated (they are the names of the Construction Kit value types).
 */
export function valueTypeFilterOptions(allTypes: string): ValueTypeFilterOption[] {
  return [
    { text: allTypes, value: null },
    ...VALUE_TYPE_FILTERS.map(([text, value]) => ({ text, value })),
  ];
}

const VALUE_TYPE_FILTERS: readonly (readonly [string, AttributeValueTypeDto])[] = [
  ['String', AttributeValueTypeDto.StringDto],
  ['Integer', AttributeValueTypeDto.IntegerDto],
  ['Double', AttributeValueTypeDto.DoubleDto],
  ['Boolean', AttributeValueTypeDto.BooleanDto],
  ['DateTime', AttributeValueTypeDto.DateTimeDto],
  ['DateTimeOffset', AttributeValueTypeDto.DateTimeOffsetDto],
  ['Enum', AttributeValueTypeDto.EnumDto],
  ['TimeSpan', AttributeValueTypeDto.TimeSpanDto],
];
