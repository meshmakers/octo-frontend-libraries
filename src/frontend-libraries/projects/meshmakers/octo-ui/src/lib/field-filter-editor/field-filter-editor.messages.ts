import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';

/**
 * UI strings of `mm-field-filter-editor`. Translation keys:
 * `MM.OCTO_UI.FIELD_FILTER_EDITOR.<member>` (`octo-ui/i18n/*.json`); a member the host does not
 * translate keeps the English default.
 */
export interface FieldFilterEditorMessages {
  includeNavigationProperties: string;
  maxDepth: string;
  loading: string;
  addFilter: string;
  addFilterTitle: string;
  removeSelected: string;
  removeSelectedTitle: string;
  columnAttributePath: string;
  attributePathPlaceholder: string;
  columnOperator: string;
  columnValue: string;
  selectVariable: string;
  removeFilter: string;
  emptyState: string;
  operatorEquals: string;
  operatorNotEquals: string;
  operatorGreaterThan: string;
  operatorGreaterEqual: string;
  operatorLessThan: string;
  operatorLessEqual: string;
  operatorLike: string;
  operatorIn: string;
  operatorNotIn: string;
  operatorAnyEquals: string;
  operatorAnyLike: string;
  operatorMatchRegEx: string;
  /** Placeholder of the value input. */
  valuePlaceholder: string;
  /** Placeholder of the value input of a list operator (In, Not In); the quote syntax is literal. */
  valueListPlaceholder: string;
}

export const DEFAULT_FIELD_FILTER_EDITOR_MESSAGES: FieldFilterEditorMessages = {
  includeNavigationProperties: 'Include Navigation Properties',
  maxDepth: 'Max Depth',
  loading: 'Loading...',
  addFilter: 'Add Filter',
  addFilterTitle: 'Add filter',
  removeSelected: 'Remove Selected',
  removeSelectedTitle: 'Remove selected filters',
  columnAttributePath: 'Attribute Path',
  attributePathPlaceholder: 'Enter attribute path',
  columnOperator: 'Operator',
  columnValue: 'Value',
  selectVariable: 'Select variable...',
  removeFilter: 'Remove this filter',
  emptyState: 'No filters defined. Click "Add Filter" to create a new filter.',
  operatorEquals: 'Equals',
  operatorNotEquals: 'Not Equals',
  operatorGreaterThan: 'Greater Than',
  operatorGreaterEqual: 'Greater Equal',
  operatorLessThan: 'Less Than',
  operatorLessEqual: 'Less Equal',
  operatorLike: 'Like',
  operatorIn: 'In',
  operatorNotIn: 'Not In',
  operatorAnyEquals: 'Any Equals',
  operatorAnyLike: 'Any Like',
  operatorMatchRegEx: 'Match RegEx',
  valuePlaceholder: 'Enter value',
  valueListPlaceholder: 'Values: A,B,C or "value,with,comma"',
};

/** Translation area of {@link FieldFilterEditorMessages}. */
export const FIELD_FILTER_EDITOR_I18N_AREA = 'FIELD_FILTER_EDITOR';

/** An operator entry of the filter editor's operator dropdown. */
export interface FieldFilterOperatorOption {
  label: string;
  value: FieldFilterOperatorsDto;
}

/** The operator dropdown entries in the order of the editor, labelled from `m`. */
export function fieldFilterOperatorOptions(m: FieldFilterEditorMessages): FieldFilterOperatorOption[] {
  return [
    { label: m.operatorEquals, value: FieldFilterOperatorsDto.EqualsDto },
    { label: m.operatorNotEquals, value: FieldFilterOperatorsDto.NotEqualsDto },
    { label: m.operatorGreaterThan, value: FieldFilterOperatorsDto.GreaterThanDto },
    { label: m.operatorGreaterEqual, value: FieldFilterOperatorsDto.GreaterEqualThanDto },
    { label: m.operatorLessThan, value: FieldFilterOperatorsDto.LessThanDto },
    { label: m.operatorLessEqual, value: FieldFilterOperatorsDto.LessEqualThanDto },
    { label: m.operatorLike, value: FieldFilterOperatorsDto.LikeDto },
    { label: m.operatorIn, value: FieldFilterOperatorsDto.InDto },
    { label: m.operatorNotIn, value: FieldFilterOperatorsDto.NotInDto },
    { label: m.operatorAnyEquals, value: FieldFilterOperatorsDto.AnyEqDto },
    { label: m.operatorAnyLike, value: FieldFilterOperatorsDto.AnyLikeDto },
    { label: m.operatorMatchRegEx, value: FieldFilterOperatorsDto.MatchRegExDto },
  ];
}
