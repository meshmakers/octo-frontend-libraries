import { Observable, from, map } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { EntitySelectDataSource, EntitySelectResult } from '@meshmakers/shared-services';
import type {
  EntitySelectDialogDataSource,
  DialogFetchOptions,
  DialogFetchResult,
  ColumnDefinition
} from '@meshmakers/shared-ui';
import { FieldFilterOperatorsDto } from '../graphQL/globalTypes';
import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';

/**
 * Represents a runtime entity for selection in config dialogs
 */
export interface RuntimeEntityItem {
  rtId: string;
  ckTypeId: string;
  rtWellKnownName?: string;
  /** Engine-computed display name (rtDisplayName); the backend guarantees a value ("<ckTypeId>@<rtId>" fallback). */
  rtDisplayName: string;
  /** Engine-computed display description (rtDisplayDescription). */
  rtDisplayDescription?: string;
  displayName: string;
}

/**
 * Data source for entity autocomplete input - filters entities by CK Type
 */
export class RuntimeEntitySelectDataSource implements EntitySelectDataSource<RuntimeEntityItem> {
  constructor(
    private getEntitiesByCkTypeGQL: GetEntitiesByCkTypeDtoGQL,
    private ckTypeId: string
  ) {}

  async onFilter(filter: string, take?: number): Promise<EntitySelectResult<RuntimeEntityItem>> {
    const result = await firstValueFrom(
      this.getEntitiesByCkTypeGQL.fetch({
        variables: {
          ckTypeId: this.ckTypeId,
          // Only rt* fields are displayed — no attributes (SECRET-safe, AB#5542).
          attributeNames: [],
          first: take ?? 10,
          fieldFilters: [
            // Search by the engine-computed display name (AB#4813); rtId matching required exact
            // hex ids and never matched what users type into an entity search.
            { attributePath: 'rtDisplayName', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: filter }
          ]
        }
      })
    );

    const items = (result.data?.runtime?.runtimeEntities?.items ?? [])
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .map(item => ({
        rtId: item.rtId,
        ckTypeId: item.ckTypeId,
        rtWellKnownName: item.rtWellKnownName ?? undefined,
        rtDisplayName: item.rtDisplayName,
        rtDisplayDescription: item.rtDisplayDescription ?? undefined,
        displayName: item.rtDisplayName
      }));

    return {
      totalCount: result.data?.runtime?.runtimeEntities?.totalCount ?? 0,
      items
    };
  }

  onDisplayEntity(entity: RuntimeEntityItem): string {
    return entity.displayName;
  }

  getIdEntity(entity: RuntimeEntityItem): string {
    return entity.rtId;
  }
}

/**
 * Column headers of the entity selection grid ({@link RuntimeEntityDialogDataSource}). Every member is
 * optional: a missing or empty one keeps its English default.
 */
export interface RuntimeEntityDialogColumnTexts {
  name?: string;
  description?: string;
  rtId?: string;
  ckType?: string;
}

/** English column headers of the entity selection grid. */
export const DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMN_MESSAGES: Required<RuntimeEntityDialogColumnTexts> = {
  name: 'Name',
  description: 'Description',
  rtId: 'RT-ID',
  ckType: 'CK Type'
};

/**
 * Dialog data source for entity selection grid with pagination and search.
 *
 * `columnTexts` gives the column headers in the host language: an object, or a function that is read
 * each time the grid asks for its columns (so a language switch is picked up). Without it the headers
 * stay English.
 */
export class RuntimeEntityDialogDataSource implements EntitySelectDialogDataSource<RuntimeEntityItem> {
  constructor(
    private getEntitiesByCkTypeGQL: GetEntitiesByCkTypeDtoGQL,
    private ckTypeId: string,
    private columnTexts?: RuntimeEntityDialogColumnTexts | (() => RuntimeEntityDialogColumnTexts)
  ) {}

  getColumns(): ColumnDefinition[] {
    const given = typeof this.columnTexts === 'function' ? this.columnTexts() : this.columnTexts;
    const text = (member: keyof RuntimeEntityDialogColumnTexts): string =>
      given?.[member] || DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMN_MESSAGES[member];
    return [
      { field: 'rtDisplayName', displayName: text('name') },
      { field: 'rtDisplayDescription', displayName: text('description') },
      { field: 'rtId', displayName: text('rtId') },
      { field: 'ckTypeId', displayName: text('ckType') }
    ];
  }

  fetchData(options: DialogFetchOptions): Observable<DialogFetchResult<RuntimeEntityItem>> {
    const fieldFilters: { attributePath: string; operator: FieldFilterOperatorsDto; comparisonValue: string }[] = [];
    if (options.textSearch && options.textSearch.trim()) {
      // Search by the engine-computed display name (AB#4813)
      fieldFilters.push({
        attributePath: 'rtDisplayName',
        operator: FieldFilterOperatorsDto.LikeDto,
        comparisonValue: options.textSearch.trim()
      });
    }

    return from(
      this.getEntitiesByCkTypeGQL.fetch({
        variables: {
          ckTypeId: this.ckTypeId,
          attributeNames: [],
          first: options.take,
          after: options.skip > 0 ? btoa(`arrayconnection:${options.skip - 1}`) : undefined,
          fieldFilters: fieldFilters.length > 0 ? fieldFilters : undefined
        }
      })
    ).pipe(
      map(result => {
        const items = (result.data?.runtime?.runtimeEntities?.items ?? [])
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .map(item => ({
            rtId: item.rtId,
            ckTypeId: item.ckTypeId,
            rtWellKnownName: item.rtWellKnownName ?? undefined,
            rtDisplayName: item.rtDisplayName,
            rtDisplayDescription: item.rtDisplayDescription ?? undefined,
            displayName: item.rtDisplayName
          }));

        return {
          data: items,
          totalCount: result.data?.runtime?.runtimeEntities?.totalCount ?? 0
        };
      })
    );
  }

  onDisplayEntity(entity: RuntimeEntityItem): string {
    return entity.displayName;
  }

  getIdEntity(entity: RuntimeEntityItem): string {
    return entity.rtId;
  }
}
