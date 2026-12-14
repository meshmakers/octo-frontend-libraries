import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, from, map, of, switchMap } from 'rxjs';
import { GetDashboardEntityDtoGQL, GetDashboardEntityQueryDto } from '../graphQL/getDashboardEntity';
import { GetCkModelsWithStateDtoGQL, GetCkModelsWithStateQueryDto } from '../graphQL/getCkModelsWithState';
import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';
import { QueryExecutorService, StreamDataExecutionArgs } from './query-executor.service';
import { QueryFamily } from '../utils/query-family';
import { GetAssociationTargetsDtoGQL, GetAssociationTargetsQueryDto } from '../graphQL/getAssociationTargets';
import { GetAssociationTargetRtIdsDtoGQL } from '../graphQL/getAssociationTargetRtIds';
import { GetCkTypeAttributesForMeshboardDtoGQL } from '../graphQL/getCkTypeAttributes';
import {
  DataSource,
  RuntimeEntityData,
  EntityAttribute,
  EntityAssociation,
  RuntimeEntityDataSource,
  AggregationQuery,
  ConstructionKitQueryDataSource,
  WidgetFilterConfig,
  RepeaterQueryDataSource
} from '../models/meshboard.models';
import { FieldFilterDto, GraphDirectionDto } from '@meshmakers/octo-services';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { clampPageSize, QUERY_PAGE_LIMIT, readAllPages } from '@meshmakers/shared-ui';
import { firstValueFrom } from 'rxjs';
import { Apollo, gql } from 'apollo-angular';
import { MeshBoardStateService } from './meshboard-state.service';
import { MeshBoardVariableService } from './meshboard-variable.service';

/**
 * Grouped data item for chart visualization
 */
export interface GroupedDataItem {
  category: string;
  value: number;
}

/**
 * Result of a CK query for charts
 */
export interface CkQueryResult {
  items: GroupedDataItem[];
  totalCount: number;
}

/**
 * Target entity with its attribute values (from associations.targets query)
 */
export interface TargetEntityWithAttributes {
  rtId: string;
  ckTypeId: string;
  rtWellKnownName?: string;
  /** Engine-computed display name (the type's displayNameRule); what the target is labelled with. */
  rtDisplayName?: string;
  attributes: EntityAttribute[];
}

/**
 * CK type attribute definition (name + value type)
 */
export interface CkTypeAttributeInfo {
  attributeName: string;
  attributeValueType: string;
}

/**
 * A single data item from a repeater query.
 * Used by Widget Group to render child widgets.
 */
export interface RepeaterDataItem {
  /** Runtime ID of the entity/row */
  rtId: string;
  /** CK Type ID */
  ckTypeId: string;
  /** Well-known name of the entity */
  rtWellKnownName?: string;
  /** All attributes as a Map for easy access */
  attributes: Map<string, unknown>;
}

/** The entity `getDashboardEntity` returns (with all association definitions after paging, AB#9825). */
type DashboardEntity = NonNullable<NonNullable<NonNullable<NonNullable<
  GetDashboardEntityQueryDto['runtime']>['runtimeEntities']>['items']>[number]>;

/** One target of `getAssociationTargets` (AB#9825). */
type AssociationTargetsEntity = NonNullable<NonNullable<NonNullable<NonNullable<
  GetAssociationTargetsQueryDto['runtime']>['runtimeEntities']>['items']>[number]>;
type AssociationTargetItem = NonNullable<NonNullable<NonNullable<NonNullable<
  AssociationTargetsEntity['associations']>['targets']>['items']>[number]>;

/** Source rtIds per request of one batched association hop (AB#7723). */
export const ASSOCIATION_HOP_SOURCE_BATCH = 100;
/** Targets read per source entity in one association hop (AB#7723). */
export const ASSOCIATION_HOP_TARGETS_PER_SOURCE = 1000;

@Injectable({
  providedIn: 'root'
})
export class MeshBoardDataService {
  private readonly getDashboardEntityGQL = inject(GetDashboardEntityDtoGQL);
  private readonly getCkModelsWithStateGQL = inject(GetCkModelsWithStateDtoGQL);
  private readonly getEntitiesByCkTypeGQL = inject(GetEntitiesByCkTypeDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly getAssociationTargetsGQL = inject(GetAssociationTargetsDtoGQL);
  private readonly getAssociationTargetRtIdsGQL = inject(GetAssociationTargetRtIdsDtoGQL);
  private readonly secretSafeNames = inject(SecretSafeAttributeNamesService);
  private readonly getCkTypeAttributesGQL = inject(GetCkTypeAttributesForMeshboardDtoGQL);
  private readonly apollo = inject(Apollo);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);

  /**
   * Fetches data based on the data source configuration
   */
  fetchData(dataSource: DataSource): Observable<RuntimeEntityData | RuntimeEntityData[] | null> {
    switch (dataSource.type) {
      case 'runtimeEntity':
        return this.fetchRuntimeEntity(dataSource);
      case 'static':
        return of(dataSource.data as RuntimeEntityData | RuntimeEntityData[]);
      default:
        return of(null);
    }
  }

  /**
   * Fetches a single runtime entity by rtId and ckTypeId
   */
  fetchRuntimeEntity(dataSource: RuntimeEntityDataSource): Observable<RuntimeEntityData | null> {
    if (!dataSource.rtId || !dataSource.ckTypeId) {
      return of(null);
    }

    return this.fetchDashboardEntity(dataSource.rtId, dataSource.ckTypeId).pipe(
      map(entity => entity ? this.mapToRuntimeEntityData(entity) : null)
    );
  }

  /**
   * Fetches a single entity with associations by rtId and ckTypeId (using generic query)
   */
  fetchEntityWithAssociations(rtId: string, ckTypeId: string): Observable<RuntimeEntityData | null> {
    return this.fetchDashboardEntity(rtId, ckTypeId).pipe(
      map(entity => entity ? this.mapToRuntimeEntityData(entity) : null)
    );
  }

  /**
   * Loads one entity with all NON-secret attributes of its type (record sub-attributes included;
   * SECRET-safe, AB#5542 — credentials never reach the dashboard) and ALL its association
   * definitions, read in pages of at most QUERY_PAGE_LIMIT (AB#9825): the first request carries
   * the entity and the first page, a follow-up request per further page selects no attributes.
   * An entity with at most one page of associations costs exactly one request. A failing page
   * fails the whole read - never a silently partial association list.
   */
  private fetchDashboardEntity(rtId: string, ckTypeId: string): Observable<DashboardEntity | null> {
    return from(this.secretSafeNames.forCkType(ckTypeId)).pipe(
      switchMap(attributeNames => from(this.readDashboardEntity(rtId, ckTypeId, attributeNames)))
    );
  }

  private async readDashboardEntity(
    rtId: string,
    ckTypeId: string,
    attributeNames: string[]
  ): Promise<DashboardEntity | null> {
    let entity: DashboardEntity | null = null;
    const definitions = await readAllPages(async after => {
      const result = await firstValueFrom(this.getDashboardEntityGQL.fetch({
        variables: {
          rtId,
          ckTypeId,
          // Follow-up pages need only the association definitions.
          attributeNames: after === null ? attributeNames : [],
          withAssociations: true,
          associationsFirst: QUERY_PAGE_LIMIT,
          associationsAfter: after
        }
      }));
      const item = result.data?.runtime?.runtimeEntities?.items?.[0] ?? null;
      if (after === null) {
        entity = item;
      }
      return item?.associations?.definitions;
    });
    const first = entity as DashboardEntity | null;
    if (!first) {
      return null;
    }
    return {
      ...first,
      associations: {
        ...first.associations,
        definitions: { ...first.associations?.definitions, items: definitions }
      }
    } as DashboardEntity;
  }

  /**
   * Maps GraphQL entity response to RuntimeEntityData
   */
  private mapToRuntimeEntityData(entity: {
    rtId: string;
    ckTypeId: string;
    rtWellKnownName?: string | null;
    rtDisplayName?: string | null;
    rtCreationDateTime?: string | null;
    rtChangedDateTime?: string | null;
    attributes?: { items?: ({ attributeName?: string | null; value?: unknown } | null)[] | null } | null;
    associations?: {
      definitions?: {
        totalCount?: number | null;
        items?: ({
          targetRtId: string;
          targetCkTypeId: string;
          originRtId: string;
          originCkTypeId: string;
          ckAssociationRoleId: string;
        } | null)[] | null;
      } | null;
    } | null;
  }): RuntimeEntityData {
    const attributes: EntityAttribute[] = (entity.attributes?.items ?? [])
      .filter((attr): attr is NonNullable<typeof attr> => attr !== null && attr.attributeName !== null)
      .map(attr => ({
        attributeName: attr.attributeName!,
        value: attr.value
      }));

    const associations: EntityAssociation[] = (entity.associations?.definitions?.items ?? [])
      .filter((assoc): assoc is NonNullable<typeof assoc> => assoc !== null)
      .map(assoc => ({
        targetRtId: assoc.targetRtId,
        targetCkTypeId: assoc.targetCkTypeId,
        originRtId: assoc.originRtId,
        originCkTypeId: assoc.originCkTypeId,
        ckAssociationRoleId: assoc.ckAssociationRoleId
      }));

    return {
      rtId: entity.rtId,
      ckTypeId: entity.ckTypeId,
      rtWellKnownName: entity.rtWellKnownName ?? undefined,
      rtDisplayName: entity.rtDisplayName ?? undefined,
      rtCreationDateTime: entity.rtCreationDateTime ?? undefined,
      rtChangedDateTime: entity.rtChangedDateTime ?? undefined,
      attributes,
      associations
    };
  }

  // ============================================================================
  // Aggregation Queries
  // ============================================================================

  // Pre-defined GraphQL queries for count aggregations
  private readonly CK_COUNTS_QUERY = gql`
    query getCkCounts {
      constructionKit {
        models { totalCount }
        types { totalCount }
        attributes { totalCount }
        associationRoles { totalCount }
        enums { totalCount }
        records { totalCount }
      }
    }
  `;

  /**
   * Fetches aggregation results for multiple queries.
   * Returns a Map of query ID to aggregated value.
   *
   * Supports:
   * - Construction Kit count queries (ConstructionKit/* types)
   * - Runtime entity count queries (any CK type)
   */
  async fetchAggregations(queries: AggregationQuery[]): Promise<Map<string, number>> {
    const results = new Map<string, number>();

    // Check if all queries are CK count queries - if so, use optimized batch query
    const ckQueries = queries.filter(q =>
      q.aggregation === 'count' && q.ckTypeId.startsWith('ConstructionKit/')
    );

    if (ckQueries.length > 0) {
      try {
        const ckCounts = await this.fetchCkCounts();

        for (const query of ckQueries) {
          const count = this.getCkCountFromResult(query.ckTypeId, ckCounts);
          results.set(query.id, count);
        }
      } catch (error) {
        console.error('Failed to fetch CK counts:', error);
        // Set all CK queries to 0 on error
        for (const query of ckQueries) {
          results.set(query.id, 0);
        }
      }
    }

    // Handle non-CK queries - count runtime entities
    const runtimeQueries = queries.filter(q =>
      q.aggregation === 'count' && !q.ckTypeId.startsWith('ConstructionKit/')
    );

    for (const query of runtimeQueries) {
      try {
        const count = await this.fetchRuntimeEntityCount(query.ckTypeId, query.filters);
        results.set(query.id, count);
      } catch (error) {
        console.error(`Failed to fetch count for ${query.ckTypeId}:`, error);
        results.set(query.id, 0);
      }
    }

    return results;
  }

  /**
   * Fetches the count of runtime entities for a given CK type.
   * Optionally applies field filters to narrow down the count.
   * Resolves MeshBoard variables in filter values.
   */
  private async fetchRuntimeEntityCount(ckTypeId: string, filters?: WidgetFilterConfig[]): Promise<number> {
    // Convert widget filters to GraphQL format with variable resolution
    const variables = this.stateService.getVariables();
    const fieldFilters: FieldFilterDto[] | undefined = this.variableService.convertToFieldFilterDto(filters, variables);

    const result = await firstValueFrom(
      this.getEntitiesByCkTypeGQL.fetch({
        variables: {
          ckTypeId,
          attributeNames: [], // count only — no attributes (SECRET-safe, AB#5542)
          first: 1, // We only need the count, not the entities
          fieldFilters
        }
      })
    );

    return result.data?.runtime?.runtimeEntities?.totalCount ?? 0;
  }

  /**
   * Fetches all Construction Kit counts in a single query.
   */
  private async fetchCkCounts(): Promise<CkCountsResult> {
    const result = await firstValueFrom(
      this.apollo.query<{ constructionKit: CkCountsResult }>({
        query: this.CK_COUNTS_QUERY,
        fetchPolicy: 'network-only'
      })
    );

    return result.data?.constructionKit ?? {
      models: { totalCount: 0 },
      types: { totalCount: 0 },
      attributes: { totalCount: 0 },
      associationRoles: { totalCount: 0 },
      enums: { totalCount: 0 },
      records: { totalCount: 0 }
    };
  }

  /**
   * Extracts the count for a specific CK type from the query result.
   */
  private getCkCountFromResult(ckTypeId: string, counts: CkCountsResult): number {
    switch (ckTypeId) {
      case 'ConstructionKit/CkModel': return counts.models?.totalCount ?? 0;
      case 'ConstructionKit/CkType': return counts.types?.totalCount ?? 0;
      case 'ConstructionKit/CkAttribute': return counts.attributes?.totalCount ?? 0;
      case 'ConstructionKit/CkAssociationRole': return counts.associationRoles?.totalCount ?? 0;
      case 'ConstructionKit/CkEnum': return counts.enums?.totalCount ?? 0;
      case 'ConstructionKit/CkRecord': return counts.records?.totalCount ?? 0;
      default: return 0;
    }
  }

  // ============================================================================
  // Construction Kit Queries
  // ============================================================================

  /**
   * Fetches data from Construction Kit and groups it for chart visualization.
   * Supports grouping by fields like modelState for pie/bar charts.
   */
  async fetchCkQueryData(dataSource: ConstructionKitQueryDataSource): Promise<CkQueryResult> {
    switch (dataSource.queryTarget) {
      case 'models':
        return this.fetchCkModelsGrouped(dataSource.groupBy);
      default:
        console.warn(`CK query target not yet implemented: ${dataSource.queryTarget}`);
        return { items: [], totalCount: 0 };
    }
  }

  // ============================================================================
  // Repeater Queries (Widget Group)
  // ============================================================================

  /**
   * Fetches data for Widget Group repeater.
   * Supports two modes:
   * 1. Query Mode: Execute a persistent query and map rows to items
   * 2. Entity Mode: Load entities by CK type with optional filters
   *
   * @param dataSource The repeater query data source configuration
   * @returns Array of RepeaterDataItem objects for rendering child widgets
   */
  async fetchRepeaterData(dataSource: RepeaterQueryDataSource): Promise<RepeaterDataItem[]> {
    // The config dialog allows 1–100; a hand-edited or imported config may hold more, but the
    // platform serves at most QUERY_PAGE_LIMIT (1000) rows per request (AB#8907).
    const maxItems = clampPageSize(dataSource.maxItems ?? 50);

    if (dataSource.queryRtId) {
      // Query Mode: Execute persistent query (runtime or stream-data).
      // `queryFamily` may be undefined for legacy configs — the executor falls
      // back to a one-time lookup keyed by rtId.
      return this.fetchRepeaterFromQuery(dataSource.queryFamily, dataSource.queryRtId, maxItems);
    } else if (dataSource.ckTypeId) {
      // Entity Mode: Load entities by CK type
      return this.fetchRepeaterFromEntities(dataSource.ckTypeId, dataSource.filters, maxItems);
    }

    console.warn('RepeaterQueryDataSource has neither queryRtId nor ckTypeId configured');
    return [];
  }

  /**
   * Fetches repeater data from a persistent query (runtime or stream-data).
   * Always sends `streamDataArgs` when a time filter is active — the runtime
   * path ignores the field, so this is safe regardless of the resolved family.
   */
  private async fetchRepeaterFromQuery(family: QueryFamily | undefined, queryRtId: string, maxItems: number): Promise<RepeaterDataItem[]> {
    try {
      // AB#7582: while the embedding host's period is invalid, a stream-data
      // repeater query is not sent (it would read the whole archive); the group
      // shows no items. Runtime queries are unaffected.
      if (this.stateService.isStreamDataBlockedByHostTimeRange()
        && (family ?? await this.queryExecutor.resolveFamily(queryRtId)) === 'streamData') {
        return [];
      }
      const streamDataArgs = this.buildRepeaterStreamDataArgs();

      const result = await firstValueFrom(
        this.queryExecutor.execute(family, queryRtId, {
          first: maxItems,
          streamDataArgs
        })
      );

      const items: RepeaterDataItem[] = [];

      for (const row of result.rows) {
        const rtId = row.rtId ?? `row-${items.length}`;
        const ckTypeId = row.ckTypeId ?? result.associatedCkTypeId ?? '';

        // Build attributes map from cells; expose both sanitised (`a_b`) and
        // original (`a.b`) keys so widget configs can address either form.
        const attributes = new Map<string, unknown>();
        for (const cell of row.cells) {
          const sanitizedPath = cell.attributePath.replace(/\./g, '_');
          attributes.set(sanitizedPath, cell.value);
          attributes.set(cell.attributePath, cell.value);
        }

        items.push({
          rtId,
          ckTypeId: ckTypeId ?? '',
          rtWellKnownName: row.rtWellKnownName ?? (attributes.get('rtWellKnownName') as string | undefined),
          attributes
        });
      }

      return items;
    } catch (error) {
      console.error('Failed to fetch repeater data from query:', error);
      return [];
    }
  }

  private buildRepeaterStreamDataArgs(): StreamDataExecutionArgs | undefined {
    const range = this.stateService.resolveCurrentTimeRange();
    if (!range) {
      return undefined;
    }
    return { from: range.from, to: range.to };
  }

  /**
   * Fetches repeater data from entities by CK type.
   * Maps entities to RepeaterDataItem objects.
   */
  private async fetchRepeaterFromEntities(
    ckTypeId: string,
    filters?: WidgetFilterConfig[],
    maxItems?: number
  ): Promise<RepeaterDataItem[]> {
    try {
      // Convert widget filters to GraphQL format with variable resolution
      const variables = this.stateService.getVariables();
      const fieldFilters = this.variableService.convertToFieldFilterDto(filters, variables);

      // Repeater templates may reference any attribute: all non-secret ones (SECRET-safe, AB#5542).
      const attributeNames = await this.secretSafeNames.forCkType(ckTypeId);
      const result = await firstValueFrom(
        this.getEntitiesByCkTypeGQL.fetch({
          variables: {
            ckTypeId,
            attributeNames,
            first: clampPageSize(maxItems ?? 50),
            fieldFilters
          }
        })
      );

      const entities = result.data?.runtime?.runtimeEntities?.items ?? [];
      const items: RepeaterDataItem[] = [];

      for (const entity of entities) {
        if (!entity) continue;

        // Build attributes map
        const attributes = new Map<string, unknown>();
        const entityAttrs = entity.attributes?.items ?? [];

        for (const attr of entityAttrs) {
          if (!attr?.attributeName) continue;
          attributes.set(attr.attributeName, attr.value);
        }

        items.push({
          rtId: entity.rtId,
          ckTypeId: entity.ckTypeId,
          rtWellKnownName: entity.rtWellKnownName ?? undefined,
          attributes
        });
      }

      return items;
    } catch (error) {
      console.error('Failed to fetch repeater data from entities:', error);
      return [];
    }
  }

  // ============================================================================
  // Association Target Queries
  // ============================================================================

  /**
   * Fetches target entities of an association group with their attributes.
   * Uses the associations.targets() GraphQL endpoint: at most `first` (default 100) targets, read
   * in pages of at most QUERY_PAGE_LIMIT (AB#9825) - a group of 2500 asks three times.
   * A failing page fails the read (no partial list).
   */
  fetchAssociationTargets(
    sourceRtId: string,
    sourceCkTypeId: string,
    targetCkTypeId: string,
    roleId: string,
    direction: 'in' | 'out',
    attributeNames?: string[],
    first?: number
  ): Observable<TargetEntityWithAttributes[]> {
    const graphDirection = direction === 'out' ? GraphDirectionDto.OutboundDto : GraphDirectionDto.InboundDto;
    const wanted = Math.max(1, Math.floor(Number(first ?? 100)) || 100);

    // Type-aware (AB#5542): only requested names that are non-secret attributes of the target type.
    return from(this.secretSafeNames.restrict(targetCkTypeId, attributeNames ?? [])).pipe(
      switchMap(safeAttributeNames => from(this.readAssociationTargets(wanted, after => this.getAssociationTargetsGQL.fetch({
        variables: {
          rtId: sourceRtId,
          ckTypeId: sourceCkTypeId,
          targetCkTypeId,
          roleId,
          direction: graphDirection,
          first: clampPageSize(wanted),
          after,
          // Always explicit; empty when the caller doesn't need attributes (e.g. childScope rtId resolution).
          attributeNames: safeAttributeNames
        }
      })))),
      map(targets => {
        return targets
          .map(t => ({
            rtId: t.rtId,
            ckTypeId: t.ckTypeId,
            rtWellKnownName: t.rtWellKnownName ?? undefined,
            rtDisplayName: t.rtDisplayName ?? undefined,
            attributes: (t.attributes?.items ?? [])
              .filter((a): a is NonNullable<typeof a> => a !== null && a.attributeName !== null)
              .map(a => ({
                attributeName: a.attributeName!,
                value: a.value
              }))
          }));
      })
    );
  }

  /** Reads up to `wanted` association targets page by page (AB#9825). */
  private async readAssociationTargets(
    wanted: number,
    fetchPage: (after: string | null) => Observable<{ data?: GetAssociationTargetsQueryDto | null }>
  ): Promise<AssociationTargetItem[]> {
    const targets: AssociationTargetItem[] = [];
    let after: string | null = null;
    while (targets.length < wanted) {
      const result: { data?: GetAssociationTargetsQueryDto | null } = await firstValueFrom(fetchPage(after));
      const connection = result.data?.runtime?.runtimeEntities?.items?.[0]?.associations?.targets;
      if (!connection && after !== null) {
        // i18n-raw-ok: logged; the widget shows its own translated error
        throw new Error(`Association targets: the read lost its connection after ${targets.length} of ${wanted} targets; the list would be incomplete.`);
      }
      targets.push(...(connection?.items ?? []).filter((t): t is AssociationTargetItem => t !== null && t !== undefined));
      if (!connection?.pageInfo?.hasNextPage || targets.length >= wanted) {
        break;
      }
      const next: string | null = connection.pageInfo.endCursor ?? null;
      if (!next || next === after) {
        // A page that says there is more but gives no new cursor: fail instead of a cut list.
        // i18n-raw-ok: logged; the widget shows its own translated error
        throw new Error(`Association targets: no new cursor after ${targets.length} of ${wanted} targets; the list would be incomplete.`);
      }
      after = next;
    }
    return targets.slice(0, wanted);
  }

  /**
   * One association hop for MANY source entities (AB#7723, multi-hop child
   * scope): the rtIds of the `targetCkTypeId` entities reached from each of
   * `sourceRtIds` (all of `sourceCkTypeId`) over `roleId` in `direction`.
   *
   * Query cost: the sources go out in batches of
   * {@link ASSOCIATION_HOP_SOURCE_BATCH} rtIds per request (`runtimeEntities(rtIds:)`
   * with the association targets nested), the batches of one hop in parallel —
   * never one request per entity. Only rtIds are selected. Per source at most
   * {@link ASSOCIATION_HOP_TARGETS_PER_SOURCE} targets are read; a truncated
   * source is logged as a warning. Duplicates are not removed here.
   * Errors propagate (the caller turns them into a failed scope).
   */
  fetchAssociationTargetRtIds(
    sourceRtIds: readonly string[],
    sourceCkTypeId: string,
    targetCkTypeId: string,
    roleId: string,
    direction: 'in' | 'out'
  ): Observable<string[]> {
    if (sourceRtIds.length === 0) {
      return of([]);
    }
    const graphDirection = direction === 'out' ? GraphDirectionDto.OutboundDto : GraphDirectionDto.InboundDto;
    const batches: string[][] = [];
    for (let i = 0; i < sourceRtIds.length; i += ASSOCIATION_HOP_SOURCE_BATCH) {
      batches.push(sourceRtIds.slice(i, i + ASSOCIATION_HOP_SOURCE_BATCH));
    }
    return forkJoin(batches.map(batch => this.getAssociationTargetRtIdsGQL.fetch({
      variables: {
        rtIds: batch,
        ckTypeId: sourceCkTypeId,
        targetCkTypeId,
        roleId,
        direction: graphDirection,
        first: batch.length,
        targetsFirst: ASSOCIATION_HOP_TARGETS_PER_SOURCE
      }
    }).pipe(map(result => {
      const rtIds: string[] = [];
      for (const source of result.data?.runtime?.runtimeEntities?.items ?? []) {
        const targets = source?.associations?.targets;
        const items = targets?.items ?? [];
        if ((targets?.totalCount ?? 0) > items.length) {
          console.warn(`Child scope hop ${roleId} → ${targetCkTypeId}: source ${String(source?.rtId)} has `
            + `${targets?.totalCount} targets, only the first ${items.length} are used.`);
        }
        for (const target of items) {
          if (target?.rtId !== null && target?.rtId !== undefined) {
            rtIds.push(String(target.rtId));
          }
        }
      }
      return rtIds;
    })))).pipe(map(perBatch => perBatch.flat()));
  }

  /**
   * Fetches CK type attribute definitions (name + type) for config dialog.
   */
  fetchCkTypeAttributes(ckTypeId: string): Observable<CkTypeAttributeInfo[]> {
    return this.getCkTypeAttributesGQL.fetch({
      variables: {
        ckTypeId,
        first: 200
      }
    }).pipe(
      map(result => {
        const ckType = result.data?.constructionKit?.types?.items?.[0];
        const attrs = ckType?.attributes?.items ?? [];

        return attrs
          .filter((a): a is NonNullable<typeof a> => a !== null)
          .map(a => ({
            attributeName: a.attributeName,
            attributeValueType: a.attributeValueType
          }));
      })
    );
  }

  // ============================================================================
  // Private Helper Methods
  // ============================================================================

  /**
   * Fetches CK models and groups them by a specified field.
   * Default groupBy is 'modelState'.
   */
  private async fetchCkModelsGrouped(groupBy = 'modelState'): Promise<CkQueryResult> {
    try {
      const result = await firstValueFrom(
        this.getCkModelsWithStateGQL.fetch()
      );

      const models = result.data?.constructionKit?.models;
      const items = models?.items ?? [];
      const totalCount = models?.totalCount ?? 0;

      // Group by the specified field
      const grouped = this.groupCkModels(items, groupBy);

      return {
        items: grouped,
        totalCount
      };
    } catch (error) {
      console.error('Failed to fetch CK models:', error);
      return { items: [], totalCount: 0 };
    }
  }

  /**
   * Groups CK model items by a specified field.
   */
  private groupCkModels(
    items: NonNullable<NonNullable<GetCkModelsWithStateQueryDto['constructionKit']>['models']>['items'],
    groupBy: string
  ): GroupedDataItem[] {
    const counts = new Map<string, number>();

    for (const item of items ?? []) {
      if (!item) continue;

      let categoryValue: string;

      if (groupBy === 'modelState') {
        categoryValue = item.modelState ?? 'Unknown';
      } else {
        // For other fields, try to access them dynamically
        categoryValue = String((item as Record<string, unknown>)[groupBy] ?? 'Unknown');
      }

      counts.set(categoryValue, (counts.get(categoryValue) ?? 0) + 1);
    }

    return Array.from(counts.entries()).map(([category, value]) => ({
      category,
      value
    }));
  }
}

interface CkCountsResult {
  models?: { totalCount?: number | null } | null;
  types?: { totalCount?: number | null } | null;
  attributes?: { totalCount?: number | null } | null;
  associationRoles?: { totalCount?: number | null } | null;
  enums?: { totalCount?: number | null } | null;
  records?: { totalCount?: number | null } | null;
}

/** @deprecated Use MeshBoardDataService instead */
export const DashboardDataService = MeshBoardDataService;
