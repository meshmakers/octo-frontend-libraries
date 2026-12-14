import { Observable, from, map } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { EntitySelectDataSource, EntitySelectResult } from '@meshmakers/shared-services';
import {
  EntitySelectDialogDataSource,
  DialogFetchOptions,
  DialogFetchResult,
  ColumnDefinition
} from '@meshmakers/shared-ui';
import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import { PersistentQueryItem } from '../../utils/runtime-entity-data-sources';
import { QueryFamily, queryFamily } from '../../utils/query-family';

/** Translation area of the persistent query pickers' data sources: keys `MM.OCTO_MESHBOARD.PERSISTENT_QUERY_DATA_SOURCES.<member>`. */
export const PERSISTENT_QUERY_DATA_SOURCES_I18N_AREA = 'PERSISTENT_QUERY_DATA_SOURCES';
/** English defaults of the query dialog column headers (mirrored in i18n/en.json). */
export const DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES = {
  columnName: 'Name',
  columnDescription: 'Description',
  columnCkType: 'CK Type',
};

/**
 * Filter the result list down to queries whose family is in the accept list.
 * Family is classified by the persistent-query entity's own CK type
 * (`ckTypeId`, e.g. `RtSimpleSdQuery`) — NOT the target type
 * (`queryCkTypeId`, e.g. `Basic.Energy/EnergyMeasurement`), which has nothing
 * to do with runtime vs stream-data.
 *
 * `null` family (unrecognised legacy query type) is kept only when 'runtime'
 * is among the accepted families — historical behavior treated everything as
 * runtime-compatible.
 */
function filterByFamily(items: PersistentQueryItem[], accept: readonly QueryFamily[]): PersistentQueryItem[] {
  if (accept.length === 0) {
    return items;
  }
  return items.filter(item => {
    const family = queryFamily(item.ckTypeId);
    if (family === null) {
      return accept.includes('runtime');
    }
    return accept.includes(family);
  });
}

/**
 * Autocomplete data source for persistent query selection.
 * Filters queries by search text using GraphQL, then narrows by family on the client.
 */
export class PersistentQueryAutocompleteDataSource implements EntitySelectDataSource<PersistentQueryItem> {
  constructor(
    private gql: GetSystemPersistentQueriesDtoGQL,
    private acceptFamilies: readonly QueryFamily[] = ['runtime', 'streamData']
  ) {}

  async onFilter(filter: string, take = 50): Promise<EntitySelectResult<PersistentQueryItem>> {
    const result = await firstValueFrom(
      this.gql.fetch({
        variables: {
          first: take,
          fieldFilters: filter ? [{ attributePath: 'name', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: filter }] : undefined
        }
      })
    );

    const rawItems = (result.data?.runtime?.systemPersistentQuery?.items ?? [])
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .map(item => ({
        rtId: item.rtId,
        name: item.name ?? '',
        description: item.description,
        ckTypeId: item.ckTypeId,
        queryCkTypeId: item.queryCkTypeId
      }));

    const items = filterByFamily(rawItems, this.acceptFamilies);

    return {
      totalCount: result.data?.runtime?.systemPersistentQuery?.totalCount ?? 0,
      items
    };
  }

  onDisplayEntity(entity: PersistentQueryItem): string {
    return entity.name;
  }

  getIdEntity(entity: PersistentQueryItem): string {
    return entity.rtId;
  }
}

/**
 * Dialog data source for persistent query selection grid.
 * Provides columns and paginated data for the entity select dialog, narrowed by family on the client.
 */
export class PersistentQueryDialogDataSource implements EntitySelectDialogDataSource<PersistentQueryItem> {
  constructor(
    private gql: GetSystemPersistentQueriesDtoGQL,
    private acceptFamilies: readonly QueryFamily[] = ['runtime', 'streamData'],
    /** Column header texts, read on every `getColumns()` call so they follow a language switch. */
    private texts: () => typeof DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES = () => DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES
  ) {}

  getColumns(): ColumnDefinition[] {
    const texts = this.texts();
    return [
      { field: 'name', displayName: texts.columnName, dataType: 'text' },
      { field: 'description', displayName: texts.columnDescription, dataType: 'text' },
      { field: 'queryCkTypeId', displayName: texts.columnCkType, dataType: 'text' }
    ];
  }

  fetchData(options: DialogFetchOptions): Observable<DialogFetchResult<PersistentQueryItem>> {
    return from(
      this.gql.fetch({
        variables: {
          first: options.take,
          after: options.skip > 0 ? btoa(`arrayconnection:${options.skip - 1}`) : undefined,
          fieldFilters: options.textSearch ? [{ attributePath: 'name', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: options.textSearch }] : undefined
        }
      })
    ).pipe(
      map(result => {
        const rawItems = (result.data?.runtime?.systemPersistentQuery?.items ?? [])
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .map(item => ({
            rtId: item.rtId,
            name: item.name ?? '',
            description: item.description,
            // The family filter classifies by the query entity's own CK type (AB#7951):
            // without it every item counts as unknown and a stream-data-only dialog lists nothing.
            ckTypeId: item.ckTypeId,
            queryCkTypeId: item.queryCkTypeId
          }));

        const items = filterByFamily(rawItems, this.acceptFamilies);

        return {
          data: items,
          totalCount: result.data?.runtime?.systemPersistentQuery?.totalCount ?? 0
        };
      })
    );
  }

  onDisplayEntity(entity: PersistentQueryItem): string {
    return entity.name;
  }

  getIdEntity(entity: PersistentQueryItem): string {
    return entity.rtId;
  }
}
