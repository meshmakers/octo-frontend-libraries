import { firstValueFrom } from 'rxjs';
import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import type {
  GetSystemPersistentQueriesDtoGQL,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../graphQL/getSystemPersistentQueries';

/**
 * Persistent query of a picker. `ckTypeId` is the query's own CK type (carries the family marker, e.g.
 * `SimpleSdQuery`); `queryCkTypeId` is the type the query queries against.
 */
export interface PersistentQueryPickerItem {
  rtId: string;
  name: string;
  description?: string | null;
  ckTypeId?: string | null;
  queryCkTypeId?: string | null;
}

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

/** Reads the persistent queries of a picker (throws when the read fails). */
export async function loadPersistentQueryItems(
  gql: GetSystemPersistentQueriesDtoGQL,
  variables: GetSystemPersistentQueriesQueryVariablesDto
): Promise<PersistentQueryPickerItem[]> {
  const result = await firstValueFrom(gql.fetch({ variables }));
  return (result.data?.runtime?.systemPersistentQuery?.items ?? [])
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .map(item => ({
      rtId: item.rtId,
      name: item.name,
      description: item.description,
      ckTypeId: item.ckTypeId,
      queryCkTypeId: item.queryCkTypeId
    }));
}

/**
 * The configured query of a widget: from the loaded page, else read by its rtId (one item), because the page
 * does not hold every query of the tenant. `null` when it does not exist or the read fails (logged); the
 * caller then keeps what the widget stored.
 */
export async function findPersistentQuery(
  gql: GetSystemPersistentQueriesDtoGQL,
  rtId: string,
  loaded: readonly PersistentQueryPickerItem[]
): Promise<PersistentQueryPickerItem | null> {
  const listed = loaded.find(q => q.rtId === rtId);
  if (listed) {
    return listed;
  }
  try {
    const items = await loadPersistentQueryItems(gql, {
      first: 1,
      fieldFilters: [{ attributePath: 'rtId', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: rtId }]
    });
    return items[0] ?? null;
  } catch (error) {
    console.error(`Could not load the configured persistent query '${rtId}':`, error);
    return null;
  }
}
