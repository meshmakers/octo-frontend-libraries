import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import type { GetSystemPersistentQueriesQueryVariablesDto } from '../graphQL/getSystemPersistentQueries';

/**
 * Page size of the persistent-query pickers (stats-grid / summary-card cell editor, process widget bindings).
 * The asset repository refuses runtime-entity reads without `first` or with `first` above 1000 once its
 * runtime query guard enforces; the picker shows the first page and finds the rest by server-side search.
 */
export const PERSISTENT_QUERY_PICKER_PAGE_SIZE = 100;

/**
 * Variables of `getSystemPersistentQueries` for a picker: one bounded page, and a typed search text as a
 * server-side `name` LIKE filter, so a query beyond the first page is found (same filter as
 * `PersistentQueryAutocompleteDataSource`). Blank text sends no filter.
 */
export function persistentQueryPickerVariables(searchText?: string | null): GetSystemPersistentQueriesQueryVariablesDto {
  const text = searchText?.trim();
  return {
    first: PERSISTENT_QUERY_PICKER_PAGE_SIZE,
    fieldFilters: text
      ? [{ attributePath: 'name', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: text }]
      : undefined
  };
}
