import { inject, Injectable } from '@angular/core';
import { Observable, firstValueFrom, from } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { AggregationTypeDto, CkRollupFunctionDto, FieldFilterDto, FieldFilterOperatorsDto, OCTO_HANDLES_PAGE_OUT_OF_RANGE, OCTO_SILENT_ERRORS, QueryModeDto, ResolveSeriesQueryInputDto, SeriesResolutionSignalDto, SortDto, SortOrdersDto, StreamDataArgumentsDto } from '@meshmakers/octo-services';
import { chunkForQuery, clampPageSize, QUERY_PAGE_LIMIT, readAllPages } from '@meshmakers/shared-ui';
import { ExecuteRuntimeQueryDtoGQL } from '../graphQL/executeRuntimeQuery';
import { ExecuteStreamDataQueryDtoGQL } from '../graphQL/executeStreamDataQuery';
import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';
import { GetStreamDataQueryArchiveDtoGQL } from '../graphQL/getStreamDataQueryArchive';
import { GetSystemPersistentQueriesDtoGQL } from '../graphQL/getSystemPersistentQueries';
import { ResolveSeriesQueryDtoGQL } from '../graphQL/resolveSeriesQuery';
import { TransientDownsamplingDtoGQL } from '../graphQL/transientDownsampling';
import { QueryFamily, queryFamily } from '../utils/query-family';

/**
 * Result of the group-aggregation source read (AB#4714, AB#8907): `groupValue → rtIds`, how many
 * source entities were read and how many exist. `truncated` is true when the read stopped at
 * {@link QueryExecutorService.ENTITY_GROUP_FETCH_CAP}, so some series may be incomplete.
 */
export interface EntityGroupsResult {
  groups: Map<string, string[]>;
  read: number;
  total: number;
  truncated: boolean;
}

/** One source entity of the group-aggregation read, as the generated query returns it. */
type EntityGroupItem = {
  rtId?: unknown;
  attributes?: { items?: ({ attributeName?: string | null; value?: unknown } | null)[] | null } | null;
} | null;

/**
 * Result of resolution-aware series routing (AB#4290). The caller runs the existing
 * stream-data downsampling query against {@link archiveRtId} with `limit = points`
 * and the column aggregation set to {@link reducingFunction}. `signal` is a truthful
 * outcome the widget can surface (e.g. a "resolution-limited" hint).
 *
 * The coverage signal (AB#5157) rides the same fields: `signal` is `CoverageLimited` when the
 * resolver's coverage filter skipped a finer rung because it holds no measured data over the
 * requested window, `actualPoints` / `diagnostic` carry the deliverable count and the rung that
 * was excluded, and {@link finerRungAvailableFrom} says from when that finer rung could serve.
 */
export interface SeriesResolutionResult {
  archiveRtId: string;
  effectiveBucketMs: number;
  points: number;
  reducingFunction: CkRollupFunctionDto;
  signal: SeriesResolutionSignalDto;
  actualPoints: number | null;
  diagnostic: string | null;
  /**
   * Earliest instant from which the coverage-excluded finer rung would be usable (AB#5157).
   * Set only on `CoverageLimited`, null otherwise. Passed through as the wire delivers it —
   * a `DateTime` scalar arrives as an ISO string unless a scalar parser turns it into a `Date` —
   * so read it through `toInstant` / `formatInstant` rather than assuming either shape.
   * Optional so that code constructing a result (mocks, adapters) written before AB#5157 keeps
   * compiling; a missing value means the same as `null`.
   */
  finerRungAvailableFrom?: Date | string | null;
}

/**
 * Time-range and downsampling arguments for stream-data persistent queries.
 * Mirrors the GraphQL input `StreamDataArguments` so widgets can build it
 * without importing generated DTO types directly.
 *
 * Backend semantics (verified against StreamDataQueryDtoType.cs and
 * StreamDataVariantExecutor.cs; `queryMode` override added in AB#4233):
 * - `from` / `to` / `limit` override the persisted query's intrinsic values
 *   when set (`execOverride?.From ?? simple.From` pattern in the resolver).
 * - `interval` is currently ignored by every variant; the downsampling path
 *   derives `(to - from) / limit` itself.
 * - `queryMode: DOWNSAMPLING` on a `SimpleSdQuery` (persisted) or the transient
 *   `simple` sub-connection now drives the downsampling execution path: with a
 *   full from/to/limit contract the backend reduces to `limit` buckets per series
 *   (per-type reducers + group-by source rtId). Without all three it falls back
 *   to raw rows. For the other variants the execution shape still comes from the
 *   CK subtype / sub-connection; `queryMode` is a no-op there.
 */
export interface StreamDataExecutionArgs {
  from?: Date | null;
  to?: Date | null;
  interval?: number | null;
  limit?: number | null;
  /**
   * `DOWNSAMPLING` switches a SimpleSdQuery / transient `simple` query to the
   * downsampling path (with from/to/limit); a no-op for the other variants.
   * Defaults to `Default` (raw rows).
   */
  queryMode?: QueryModeDto;
  /**
   * Source runtime ids to scope the query to. When set, replaces the persisted
   * RtIds on the query at execution time — used to scope a stream-data widget to
   * the entities resolved from a selected asset (e.g. the EnergyMeasurement rtIds
   * under a picked MeteringPoint). An empty array is treated as "no scope".
   */
  rtIds?: string[] | null;
}

export interface QueryExecutionOptions {
  /** Page size — passed to the GraphQL `first` variable. */
  first?: number | null;
  /** Cursor — passed to the GraphQL `after` variable. */
  after?: string | null;
  /** Optional column / row sort definitions. */
  sortOrder?: SortDto[] | null;
  /** Field filters applied to the query rows. */
  fieldFilter?: FieldFilterDto[] | null;
  /** Stream-data-only: time-range, interval, limit, queryMode. Ignored for runtime queries. */
  streamDataArgs?: StreamDataExecutionArgs | null;
  /**
   * Entity-selector scope (AB#7725): the source rtIds a widget bound to an entity
   * selector is restricted to. Applied on the server for both families:
   * - runtime queries (SimpleRtQuery, AggregationRtQuery, GroupingAggregationRtQuery):
   *   adds the field filter `rtId IN (scopeRtIds)`, AND-combined with
   *   {@link fieldFilter} and the persisted query's own filters — a grouping or
   *   aggregation query aggregates over the scoped entities only;
   * - stream-data queries: sent as `arg.rtIds` unless `streamDataArgs.rtIds` is set.
   *
   * `null`/`undefined` or an empty array means "no scope" (the query runs as saved).
   * An empty scope must never reach the executor: callers skip the query instead
   * (`StreamDataScope.kind === 'empty'`, AB#7721).
   */
  scopeRtIds?: string[] | null;
  /** Force a network round-trip instead of using the Apollo cache. */
  forceRefresh?: boolean;
  /**
   * Stream-data only (AB#7985): errors of this call are logged to the console, never
   * toasted by the global GraphQL error link ({@link OCTO_SILENT_ERRORS}). For probe calls
   * whose caller handles the failure itself (e.g. a retry with a time window).
   */
  silentErrors?: boolean;
  /**
   * Runtime and stream-data queries (AB#8805): the caller recovers from a page window beyond the
   * result set itself (INCOMPLETE_SLICE), so the global GraphQL error link neither logs nor toasts
   * that answer ({@link OCTO_HANDLES_PAGE_OUT_OF_RANGE}); every other error is still toasted.
   */
  handlesPageOutOfRange?: boolean;
}

export interface QueryColumnInfo {
  attributePath: string;
  attributeValueType?: string | null;
  aggregationType?: string | null;
}

export interface QueryCell {
  attributePath: string;
  value: unknown;
}

/**
 * Unified result-row shape across runtime and stream-data queries.
 * `__typename` lets callers distinguish row kinds when needed
 * (`RtSimpleQueryRow`, `RtAggregationQueryRow`, `RtGroupingAggregationQueryRow`,
 * `StreamDataQueryRow`).
 *
 * Stream-data rows surface `timestamp`, `rtWellKnownName`,
 * `rtCreationDateTime`, and `rtChangedDateTime` directly on the row — useful
 * for time-series x-axes. Runtime rows leave those fields undefined.
 */
export interface QueryResultRow {
  __typename?: string;
  rtId?: string | null;
  ckTypeId?: string | null;
  timestamp?: Date | null;
  rtWellKnownName?: string | null;
  rtCreationDateTime?: Date | null;
  rtChangedDateTime?: Date | null;
  cells: QueryCell[];
}

export interface QueryExecutionResult {
  family: QueryFamily;
  queryRtId?: string | null;
  associatedCkTypeId?: string | null;
  columns: QueryColumnInfo[];
  rows: QueryResultRow[];
  totalCount: number;
  hasNextPage: boolean;
  endCursor?: string | null;
}

/** The query item of one `executeRuntimeQuery` page, as far as the executor reads it. */
interface RuntimeQueryItem {
  queryRtId?: string | null;
  associatedCkTypeId?: string | null;
  columns?: readonly ({ attributePath?: string | null; attributeValueType?: string | null; aggregationType?: string | null } | null)[] | null;
  rows?: {
    totalCount?: number | null;
    pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
    items?: (unknown | null)[] | null;
  } | null;
}

const EMPTY_RESULT_BASE = Object.freeze({
  queryRtId: null,
  associatedCkTypeId: null,
  columns: [] as QueryColumnInfo[],
  rows: [] as QueryResultRow[],
  totalCount: 0,
  hasNextPage: false,
  endCursor: null
});

/**
 * Executes persistent queries by rtId and returns a unified result shape
 * regardless of whether the underlying query is runtime-data or stream-data.
 *
 * Widgets consume `QueryExecutionResult` and stay agnostic about which family
 * the saved query belongs to — switching a widget's data source between
 * runtime and stream-data is purely a configuration change.
 */
@Injectable({ providedIn: 'root' })
export class QueryExecutorService {
  private readonly runtimeGql = inject(ExecuteRuntimeQueryDtoGQL);
  private readonly streamDataGql = inject(ExecuteStreamDataQueryDtoGQL);
  private readonly persistentQueriesGql = inject(GetSystemPersistentQueriesDtoGQL);
  private readonly resolveSeriesGql = inject(ResolveSeriesQueryDtoGQL);
  private readonly queryArchiveGql = inject(GetStreamDataQueryArchiveDtoGQL);
  private readonly downsampleGql = inject(TransientDownsamplingDtoGQL);
  private readonly entitiesGql = inject(GetEntitiesByCkTypeDtoGQL);
  private readonly secretSafeNames = inject(SecretSafeAttributeNamesService);

  /**
   * Cache of resolved query families, keyed by query rtId. Filled lazily for
   * legacy widget configs that pre-date the `queryFamily` field — saves a
   * round-trip on every refresh.
   */
  private readonly familyCache = new Map<string, QueryFamily>();

  execute(family: QueryFamily | undefined, queryRtId: string, options: QueryExecutionOptions = {}): Observable<QueryExecutionResult> {
    if (family) {
      return family === 'streamData'
        ? this.executeStreamData(queryRtId, options)
        : this.executeRuntime(queryRtId, options);
    }

    // Family unknown — look it up from the persistent-query entity once and
    // route accordingly. Legacy widget configs (saved before queryFamily was
    // persisted) hit this path; subsequent calls in the same session use the
    // cached family.
    return from(this.resolveFamily(queryRtId)).pipe(
      switchMap(resolved => resolved === 'streamData'
        ? this.executeStreamData(queryRtId, options)
        : this.executeRuntime(queryRtId, options))
    );
  }

  /**
   * Resolves the family of a persistent query by rtId. Falls back to
   * `'runtime'` when the query type cannot be classified — this matches the
   * pre-Phase-1 behavior.
   */
  async resolveFamily(queryRtId: string): Promise<QueryFamily> {
    const cached = this.familyCache.get(queryRtId);
    if (cached) return cached;

    try {
      const result = await firstValueFrom(this.persistentQueriesGql.fetch({
        variables: {
          first: 1,
          fieldFilters: [{ attributePath: 'rtId', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: queryRtId }]
        }
      }));
      const item = result.data?.runtime?.systemPersistentQuery?.items?.[0];
      const resolved = queryFamily(item?.ckTypeId ?? null) ?? 'runtime';
      this.familyCache.set(queryRtId, resolved);
      return resolved;
    } catch (error) {
      console.warn('QueryExecutorService: family lookup failed for', queryRtId, '— defaulting to runtime', error);
      return 'runtime';
    }
  }

  /**
   * Runs a persisted runtime query. Every request carries a bounded `first` (AB#10754): the asset
   * repository's runtime query guard refuses `executeRuntimeQuery` without `first` or above
   * {@link QUERY_PAGE_LIMIT} (ASSET1007 under Enforce).
   * - With `options.first` one page of `clampPageSize(first)` rows is read (`after` passed through);
   *   table, repeater and pickers page themselves.
   * - Without `options.first` every page of at most {@link QUERY_PAGE_LIMIT} rows is read with
   *   `readAllPages` (cursor `after` = previous `endCursor`) and the merged rows are returned with
   *   `hasNextPage: false` and the server's `totalCount` - the same rows a widget got before. A
   *   failing later page, or one that says there is more without a new cursor, rejects: the widget
   *   shows its error state, never a shortened chart.
   */
  executeRuntime(queryRtId: string, options: QueryExecutionOptions = {}): Observable<QueryExecutionResult> {
    if (options.first !== undefined && options.first !== null) {
      return this.fetchRuntimePage(queryRtId, options, clampPageSize(options.first), options.after ?? null).pipe(
        map(queryItem => {
          if (!queryItem) {
            return { family: 'runtime' as const, ...EMPTY_RESULT_BASE };
          }
          return this.toRuntimeResult(queryItem, queryItem.rows?.items,
            queryItem.rows?.pageInfo?.hasNextPage ?? false, queryItem.rows?.pageInfo?.endCursor ?? null);
        })
      );
    }
    return from(this.readAllRuntimeRows(queryRtId, options));
  }

  /** Reads every page of a runtime query (at most {@link QUERY_PAGE_LIMIT} rows each), fail-closed. */
  private async readAllRuntimeRows(queryRtId: string, options: QueryExecutionOptions): Promise<QueryExecutionResult> {
    let firstItem: RuntimeQueryItem | null = null;
    let endCursor: string | null = null;
    const rows = await readAllPages<unknown>(async (after) => {
      const queryItem = await firstValueFrom(
        this.fetchRuntimePage(queryRtId, options, QUERY_PAGE_LIMIT, after ?? options.after ?? null));
      if (!queryItem) {
        return null;
      }
      if (firstItem && !queryItem.rows) {
        // A follow-up page without its rows connection would end the read early: fail instead
        // (readAllPages rejects a missing connection after the first page), never a shortened result.
        return null;
      }
      firstItem ??= queryItem;
      endCursor = queryItem.rows?.pageInfo?.endCursor ?? endCursor;
      return queryItem.rows ?? { items: [] };
    });
    if (!firstItem) {
      return { family: 'runtime', ...EMPTY_RESULT_BASE };
    }
    return this.toRuntimeResult(firstItem, rows, false, endCursor);
  }

  private fetchRuntimePage(
    queryRtId: string,
    options: QueryExecutionOptions,
    first: number,
    after: string | null
  ): Observable<RuntimeQueryItem | null> {
    return this.runtimeGql.fetch({
      variables: {
        rtId: queryRtId,
        first,
        after: after ?? undefined,
        fieldFilter: QueryExecutorService.withRtIdScope(options.fieldFilter, options.scopeRtIds)
      },
      fetchPolicy: options.forceRefresh ? 'network-only' : 'cache-first',
      ...QueryExecutorService.operationContext({ handlesPageOutOfRange: options.handlesPageOutOfRange })
    }).pipe(
      map(result => (result.data?.runtime?.runtimeQuery?.items?.[0] ?? null) as RuntimeQueryItem | null)
    );
  }

  private toRuntimeResult(
    queryItem: RuntimeQueryItem,
    rows: readonly unknown[] | null | undefined,
    hasNextPage: boolean,
    endCursor: string | null
  ): QueryExecutionResult {
    return {
      family: 'runtime',
      queryRtId: queryItem.queryRtId ?? null,
      associatedCkTypeId: queryItem.associatedCkTypeId ?? null,
      columns: this.mapColumns(queryItem.columns),
      rows: this.mapRuntimeRows(rows),
      totalCount: queryItem.rows?.totalCount ?? 0,
      hasNextPage,
      endCursor
    };
  }

  executeStreamData(queryRtId: string, options: QueryExecutionOptions = {}): Observable<QueryExecutionResult> {
    const streamDataArgs = QueryExecutorService.withStreamDataScope(options.streamDataArgs, options.scopeRtIds);
    const arg = streamDataArgs ? this.buildStreamDataArg(streamDataArgs) : undefined;
    return this.streamDataGql.fetch({
      variables: {
        rtId: queryRtId,
        first: options.first ?? undefined,
        after: options.after ?? undefined,
        sortOrder: options.sortOrder ?? undefined,
        fieldFilter: options.fieldFilter ?? undefined,
        arg
      },
      fetchPolicy: options.forceRefresh ? 'network-only' : 'cache-first',
      ...QueryExecutorService.operationContext(options)
    }).pipe(
      map(result => {
        const queryItem = result.data?.streamData?.streamDataQuery?.items?.[0];
        if (!queryItem) {
          return { family: 'streamData', ...EMPTY_RESULT_BASE };
        }
        return {
          family: 'streamData' as const,
          queryRtId: queryItem.queryRtId ?? null,
          associatedCkTypeId: queryItem.associatedCkTypeId ?? null,
          columns: this.mapColumns(queryItem.columns),
          rows: this.mapStreamDataRows(queryItem.rows?.items),
          totalCount: queryItem.rows?.totalCount ?? 0,
          hasNextPage: queryItem.rows?.pageInfo?.hasNextPage ?? false,
          endCursor: queryItem.rows?.pageInfo?.endCursor ?? null
        };
      })
    );
  }

  /**
   * Column metadata of a persisted stream-data query for the widget config pickers.
   * Runs the query with `first: 1` and its own window first; a query that cannot run
   * without a window — an `Integral` column over a raw archive requires from/to
   * (AB#7921) — fails or returns no columns, so it is run once more with `window`
   * (the board's time window or a recent default, see `columnProbeWindow`). The error of
   * the retry propagates. `options.forceRefresh` bypasses the Apollo cache for both calls.
   *
   * The first, window-less attempt is a probe: its error is expected for such queries
   * and is not shown as an error toast (AB#7985). Only the retry's error reaches the
   * global error handler.
   */
  async fetchStreamDataColumns(
    queryRtId: string,
    window: { from: Date; to: Date },
    options: Pick<QueryExecutionOptions, 'forceRefresh'> = {}
  ): Promise<QueryColumnInfo[]> {
    const result = await this.executeWithProbeWindow('streamData', queryRtId,
      { first: 1, forceRefresh: options.forceRefresh ?? false }, window);
    return result.columns;
  }

  /**
   * Runs a persisted query for a config picker (column list, category values, AB#7975).
   * Runtime queries run once as {@link execute}. A stream-data query runs with its own
   * window first — silently, its refusal is expected for an Integral query without from/to
   * (AB#7985) — and, when that fails or returns no columns, once more with `window`
   * (`columnProbeWindow`). The error of the retry propagates and is shown.
   */
  async executeWithProbeWindow(
    family: QueryFamily | undefined,
    queryRtId: string,
    options: QueryExecutionOptions,
    window: { from: Date; to: Date }
  ): Promise<QueryExecutionResult> {
    const resolved = family ?? await this.resolveFamily(queryRtId);
    if (resolved !== 'streamData') {
      return firstValueFrom(this.executeRuntime(queryRtId, options));
    }
    try {
      const result = await firstValueFrom(this.executeStreamData(queryRtId, { ...options, silentErrors: true }));
      if (result.columns.length > 0) {
        return result;
      }
    } catch {
      // Fall through to the windowed retry below.
    }
    return firstValueFrom(this.executeStreamData(queryRtId, {
      ...options,
      silentErrors: false,
      streamDataArgs: { ...options.streamDataArgs, from: window.from, to: window.to }
    }));
  }

  /**
   * Resolution-aware series routing (AB#4290): asks the backend which archive/rollup to
   * query for a base archive family, time window and target point count — so a widget can
   * render ~`targetPoints` points without knowing which physical archive holds the data at a
   * usable grain. The caller then runs {@link executeStreamData} (downsampling) against the
   * returned `archiveRtId` with `limit = points`. Returns null when StreamData is not enabled.
   */
  async resolveSeriesQuery(input: ResolveSeriesQueryInputDto): Promise<SeriesResolutionResult | null> {
    const result = await firstValueFrom(
      this.resolveSeriesGql.fetch({ variables: { input }, fetchPolicy: 'network-only' })
    );
    const decision = result.data?.streamData?.resolveSeriesQuery;
    if (!decision) {
      return null;
    }
    return {
      archiveRtId: String(decision.archiveRtId),
      effectiveBucketMs: Number(decision.effectiveBucketMs),
      points: decision.points,
      reducingFunction: decision.reducingFunction,
      signal: decision.signal,
      actualPoints: decision.actualPoints ?? null,
      diagnostic: decision.diagnostic ?? null,
      finerRungAvailableFrom: decision.finerRungAvailableFrom ?? null
    };
  }

  /**
   * Resolution-aware routing (AB#4290): reads a persisted stream-data query's base archive rtId
   * and target CK type WITHOUT executing the query (the `rows` sub-connection is not selected), so
   * a widget can feed the archive to {@link resolveSeriesQuery} and use the CK type to resolve
   * per-series labels. Also reads the query's persisted RtIds pin
   * (`System/StreamDataQuery.RtIds`) from the runtime entity — the transient downsampling path
   * bypasses the persisted query execution, so widgets must re-apply the pin themselves
   * (AB#4818). `rtIds` is null when the query has no pin (or is not a SimpleSdQuery).
   * Returns null when the query is missing or has no archive.
   */
  async fetchQueryArchive(queryRtId: string): Promise<{ archiveRtId: string; ckTypeId: string | null; rtIds: string[] | null } | null> {
    const result = await firstValueFrom(
      this.queryArchiveGql.fetch({ variables: { rtId: queryRtId }, fetchPolicy: 'cache-first' })
    );
    const item = result.data?.streamData?.streamDataQuery?.items?.[0];
    if (item?.archiveRtId == null) {
      return null;
    }
    const pinned = result.data?.runtime?.systemSimpleSdQuery?.items?.[0]?.rtIds;
    return {
      archiveRtId: String(item.archiveRtId),
      ckTypeId: item.associatedCkTypeId != null ? String(item.associatedCkTypeId) : null,
      rtIds: pinned && pinned.length > 0 ? pinned.map(String) : null
    };
  }

  /**
   * Resolution-aware routing (AB#4290): runs the AB#4233 downsampling query against an explicit
   * archive rtId (the rollup/base chosen by {@link resolveSeriesQuery}), reducing `sourcePath`
   * with `aggregation` to at most `limit` buckets. The transient downsampling groups by bin
   * (not by source rtId), so callers that need per-series lines scope `rtIds` to one source
   * entity per call. Returns the unified rows; each row's single value cell carries the reduced
   * value under its wire column name (e.g. `amountvalue_sum`) alongside the bin `timestamp`.
   */
  async downsampleByArchive(params: {
    archiveRtId: string;
    from: Date;
    to: Date;
    limit: number;
    sourcePath: string;
    aggregation: string;
    rtIds?: string[] | null;
    fieldFilter?: FieldFilterDto[] | null;
  }): Promise<QueryResultRow[]> {
    const result = await firstValueFrom(
      this.downsampleGql.fetch({
        variables: {
          archiveRtId: params.archiveRtId,
          from: params.from,
          to: params.to,
          limit: params.limit,
          columnPaths: [{ attributePath: params.sourcePath, aggregationType: params.aggregation as AggregationTypeDto }],
          rtIds: params.rtIds && params.rtIds.length > 0 ? params.rtIds : undefined,
          fieldFilter: params.fieldFilter ?? undefined
        },
        fetchPolicy: 'network-only'
      })
    );
    const rows = result.data?.streamData?.transientStreamDataQuery?.downsampling?.items?.[0]?.rows?.items;
    return this.mapStreamDataRows(rows);
  }

  /**
   * Best-effort per-series labels for resolution-aware fan-out (AB#4290): reads each source
   * entity's attribute matching `labelField` (canonical, case/underscore-insensitive so an archive
   * column name maps to its CK attribute). Entities that fail to load or lack the attribute are
   * simply omitted; the caller falls back to the rtId. Returns a `rtId → label` map.
   */
  async fetchSeriesLabels(ckTypeId: string, rtIds: string[], labelField: string): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const canon = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const wanted = canon(labelField);
    const attributeNames = await this.matchingAttributeNames(ckTypeId, wanted, canon);
    await Promise.all(rtIds.map(async rtId => {
      try {
        const res = await firstValueFrom(this.entitiesGql.fetch({ variables: { ckTypeId, rtId, first: 1, attributeNames } }));
        const item = res.data?.runtime?.runtimeEntities?.items?.[0];
        const attr = item?.attributes?.items?.find(a => !!a?.attributeName && canon(a.attributeName) === wanted);
        if (attr?.value != null) {
          map.set(rtId, String(attr.value));
        }
      } catch {
        // Labels are best-effort; the fan-out falls back to the rtId.
      }
    }));
    return map;
  }

  /**
   * The non-secret attribute names of `ckTypeId` whose canonical form matches `wanted`
   * (SECRET-safe explicit list, AB#5542). Empty when nothing matches — the caller then falls back
   * as for a missing attribute.
   */
  private async matchingAttributeNames(ckTypeId: string, wanted: string, canon: (s: string) => string): Promise<string[]> {
    return (await this.secretSafeNames.forCkType(ckTypeId)).filter(n => canon(n) === wanted);
  }

  /** Cap on the source-entity population read for group-aggregation (AB#4714). A truncated read is
   *  logged and reported to the widget ({@link EntityGroupsResult.truncated}), never silent. */
  static readonly ENTITY_GROUP_FETCH_CAP = 5000;

  /**
   * Group-aggregation source resolution (AB#4714): the `groupValue → rtIds` map of
   * {@link fetchEntityGroupsWithInfo}, for callers that need no truncation info.
   */
  async fetchEntityGroups(
    ckTypeId: string,
    groupField: string,
    restrictRtIds?: string[]
  ): Promise<Map<string, string[]>> {
    return (await this.fetchEntityGroupsWithInfo(ckTypeId, groupField, restrictRtIds)).groups;
  }

  /**
   * Group-aggregation source resolution (AB#4714): reads the source entities of `ckTypeId` and
   * buckets their rtIds by the value of `groupField` (canonical match — case and non-alphanumerics
   * are ignored, so an archive column name maps to its CK attribute). Optionally restricted to
   * `restrictRtIds` (an entity-selector scope): the restriction is applied server-side as an
   * `rtId IN` field filter (so the {@link ENTITY_GROUP_FETCH_CAP} counts scoped entities only), and
   * entities outside the set are dropped again on the client as a guard. Entities whose group
   * attribute is missing/null are omitted (they cannot be attributed to a line).
   *
   * The platform serves at most {@link QUERY_PAGE_LIMIT} entities per request and refuses an
   * `rtId IN` filter request above it (AB#8907): the read pages with `first` ≤ 1000 (cursor `after`,
   * sorted by rtId so pages neither overlap nor leave gaps), a scope of more than 1000 rtIds is sent
   * in blocks of at most 1000, and the read stops at {@link ENTITY_GROUP_FETCH_CAP} entities over all
   * blocks. A truncated read is logged and returned as `truncated` (never silently capped).
   */
  async fetchEntityGroupsWithInfo(
    ckTypeId: string,
    groupField: string,
    restrictRtIds?: string[]
  ): Promise<EntityGroupsResult> {
    const groups = new Map<string, string[]>();
    const canon = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const wanted = canon(groupField);
    const restrict = restrictRtIds && restrictRtIds.length > 0 ? new Set(restrictRtIds) : null;
    const cap = QueryExecutorService.ENTITY_GROUP_FETCH_CAP;

    const attributeNames = await this.matchingAttributeNames(ckTypeId, wanted, canon);
    // One unscoped read, or one read per block of at most QUERY_PAGE_LIMIT scope rtIds.
    const scopes: (string[] | undefined)[] = restrict ? chunkForQuery([...restrict]) : [undefined];
    const items: EntityGroupItem[] = [];
    let total = 0;
    for (const scope of scopes) {
      let offset = 0;
      let scopeTotal: number | null = null;
      while (items.length < cap) {
        const res = await firstValueFrom(
          this.entitiesGql.fetch({ variables: {
            ckTypeId,
            attributeNames,
            first: Math.min(QUERY_PAGE_LIMIT, cap - items.length),
            after: offset > 0 ? btoa(`arrayconnection:${offset - 1}`) : undefined,
            sort: [{ attributePath: 'rtId', sortOrder: SortOrdersDto.AscendingDto }],
            fieldFilters: QueryExecutorService.withRtIdScope(undefined, scope)
          } })
        );
        const connection = res.data?.runtime?.runtimeEntities;
        const page = connection?.items ?? [];
        scopeTotal ??= connection?.totalCount ?? page.length;
        items.push(...page);
        offset += page.length;
        if (page.length === 0 || offset >= scopeTotal) break;
      }
      // A block not read (cap reached before it) still counts towards the total: one count request.
      total += scopeTotal ?? await this.countEntities(ckTypeId, scope);
    }

    const truncated = total > items.length;
    if (truncated) {
      console.warn(
        `Group-aggregation: ${ckTypeId} has ${total} entities but only ${items.length} were read `
        + `(cap ${cap}); some series may be incomplete.`
      );
    }

    for (const item of items) {
      const rtId = item?.rtId != null ? String(item.rtId) : null;
      if (!rtId || (restrict && !restrict.has(rtId))) continue;
      const attr = item?.attributes?.items?.find(a => !!a?.attributeName && canon(a.attributeName) === wanted);
      if (attr?.value == null) continue;
      const groupValue = String(attr.value);
      const bucket = groups.get(groupValue);
      if (bucket) {
        bucket.push(rtId);
      } else {
        groups.set(groupValue, [rtId]);
      }
    }
    return { groups, read: items.length, total, truncated };
  }

  /** Number of entities of `ckTypeId` (optionally within one scope block), read with a one-row page. */
  private async countEntities(ckTypeId: string, scope: string[] | undefined): Promise<number> {
    const res = await firstValueFrom(
      this.entitiesGql.fetch({ variables: {
        ckTypeId,
        attributeNames: [],
        first: 1,
        fieldFilters: QueryExecutorService.withRtIdScope(undefined, scope)
      } })
    );
    return res.data?.runtime?.runtimeEntities?.totalCount ?? 0;
  }

  /**
   * Runtime entity-selector scope (AB#7725): appends `rtId IN (scopeRtIds)` to the
   * caller's field filters. The backend AND-combines all runtime field filters with
   * the persisted query's filters before the database query, so simple rows as well
   * as aggregation / grouping results cover the scoped entities only. Returns the
   * caller's filters unchanged (or `undefined`) when there is no scope.
   */
  /**
   * Apollo operation context of a query call: {@link OCTO_SILENT_ERRORS} for `silentErrors`,
   * {@link OCTO_HANDLES_PAGE_OUT_OF_RANGE} for `handlesPageOutOfRange` (AB#8805). Empty when neither is set.
   */
  static operationContext(options: Pick<QueryExecutionOptions, 'silentErrors' | 'handlesPageOutOfRange'>): { context?: Record<string, boolean> } {
    const context: Record<string, boolean> = {};
    if (options.silentErrors) {
      context[OCTO_SILENT_ERRORS] = true;
    }
    if (options.handlesPageOutOfRange) {
      context[OCTO_HANDLES_PAGE_OUT_OF_RANGE] = true;
    }
    return Object.keys(context).length > 0 ? { context } : {};
  }

  static withRtIdScope(fieldFilter: FieldFilterDto[] | null | undefined, scopeRtIds: string[] | null | undefined): FieldFilterDto[] | undefined {
    if (!scopeRtIds || scopeRtIds.length === 0) {
      return fieldFilter ?? undefined;
    }
    return [
      ...(fieldFilter ?? []),
      { attributePath: 'rtId', operator: FieldFilterOperatorsDto.InDto, comparisonValue: scopeRtIds }
    ];
  }

  /** Stream-data entity-selector scope: `scopeRtIds` fill `rtIds` unless the caller set them. */
  private static withStreamDataScope(args: StreamDataExecutionArgs | null | undefined, scopeRtIds: string[] | null | undefined): StreamDataExecutionArgs | null | undefined {
    if (!scopeRtIds || scopeRtIds.length === 0 || (args?.rtIds && args.rtIds.length > 0)) {
      return args;
    }
    return { ...args, rtIds: scopeRtIds };
  }

  private buildStreamDataArg(args: StreamDataExecutionArgs): StreamDataArgumentsDto | undefined {
    // Skip the entire `arg` field when the caller has nothing to override —
    // the persisted query then runs with its intrinsic from/to/limit and the
    // GraphQL request stays minimal.
    const hasRtIds = args.rtIds != null && args.rtIds.length > 0;
    const hasOverride = args.from != null || args.to != null || args.interval != null || args.limit != null || args.queryMode != null || hasRtIds;
    if (!hasOverride) {
      return undefined;
    }
    // `queryMode` defaults to Default because the schema requires it. The
    // backend dispatcher ignores it (variant comes from the persisted entity's
    // CK subtype); see the type-level doc comment for the full story.
    return {
      from: args.from ?? undefined,
      to: args.to ?? undefined,
      interval: args.interval ?? undefined,
      limit: args.limit ?? undefined,
      rtIds: hasRtIds ? args.rtIds : undefined,
      queryMode: args.queryMode ?? QueryModeDto.DefaultDto
    };
  }

  private mapColumns(columns: readonly ({ attributePath?: string | null; attributeValueType?: string | null; aggregationType?: string | null } | null)[] | null | undefined): QueryColumnInfo[] {
    if (!columns) return [];
    const result: QueryColumnInfo[] = [];
    for (const col of columns) {
      if (!col?.attributePath) continue;
      result.push({
        attributePath: col.attributePath,
        attributeValueType: col.attributeValueType ?? null,
        aggregationType: col.aggregationType ?? null
      });
    }
    return result;
  }

  private mapRuntimeRows(rows: readonly unknown[] | null | undefined): QueryResultRow[] {
    if (!rows) return [];
    const result: QueryResultRow[] = [];
    for (const row of rows) {
      if (!row) continue;
      const r = row as { __typename?: string; rtId?: string; ckTypeId?: string; cells?: { items?: ({ attributePath?: string; value?: unknown } | null)[] | null } | null };
      result.push({
        __typename: r.__typename,
        rtId: r.rtId ?? null,
        ckTypeId: r.ckTypeId ?? null,
        cells: this.mapCells(r.cells?.items)
      });
    }
    return result;
  }

  private mapStreamDataRows(rows: readonly unknown[] | null | undefined): QueryResultRow[] {
    if (!rows) return [];
    const result: QueryResultRow[] = [];
    for (const row of rows) {
      if (!row) continue;
      const r = row as {
        __typename?: string;
        rtId?: string;
        ckTypeId?: { fullName?: string | null } | string | null;
        timestamp?: Date | null;
        rtWellKnownName?: string | null;
        rtCreationDateTime?: Date | null;
        rtChangedDateTime?: Date | null;
        cells?: { items?: ({ attributePath?: string; value?: unknown } | null)[] | null } | null;
      };
      const ckTypeId = typeof r.ckTypeId === 'string' ? r.ckTypeId : (r.ckTypeId?.fullName ?? null);
      result.push({
        __typename: r.__typename ?? 'StreamDataQueryRow',
        rtId: r.rtId ?? null,
        ckTypeId,
        timestamp: r.timestamp ?? null,
        rtWellKnownName: r.rtWellKnownName ?? null,
        rtCreationDateTime: r.rtCreationDateTime ?? null,
        rtChangedDateTime: r.rtChangedDateTime ?? null,
        cells: this.mapCells(r.cells?.items)
      });
    }
    return result;
  }

  private mapCells(cells: readonly ({ attributePath?: string; value?: unknown } | null)[] | null | undefined): QueryCell[] {
    if (!cells) return [];
    const result: QueryCell[] = [];
    for (const cell of cells) {
      if (!cell?.attributePath) continue;
      result.push({ attributePath: cell.attributePath, value: cell.value });
    }
    return result;
  }
}
