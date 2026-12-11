import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { firstValueFrom, of, throwError } from 'rxjs';
import { CkRollupFunctionDto, FieldFilterOperatorsDto, OCTO_HANDLES_PAGE_OUT_OF_RANGE, OCTO_SILENT_ERRORS, OctoErrorLink, QueryModeDto, SeriesResolutionSignalDto } from '@meshmakers/octo-services';
import { QueryExecutorService } from './query-executor.service';
import { ExecuteRuntimeQueryDtoGQL } from '../graphQL/executeRuntimeQuery';
import { ExecuteStreamDataQueryDtoGQL } from '../graphQL/executeStreamDataQuery';
import { GetSystemPersistentQueriesDtoGQL } from '../graphQL/getSystemPersistentQueries';
import { ResolveSeriesQueryDtoGQL } from '../graphQL/resolveSeriesQuery';
import { GetStreamDataQueryArchiveDtoGQL } from '../graphQL/getStreamDataQueryArchive';
import { TransientDownsamplingDtoGQL } from '../graphQL/transientDownsampling';
import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';

/**
 * Specs for QueryExecutorService — covers the GraphQL-shape → flat result mapping
 * and the family-driven dispatch (incl. lazy family lookup for legacy widget configs).
 *
 * The raw Apollo response wraps `cells` in a Relay-style connection (`{ items: [...] }`);
 * the executor flattens it to `cells: QueryCell[]` before widgets ever see it.
 * These specs lock that contract in place.
 */
describe('QueryExecutorService', () => {
  let service: QueryExecutorService;
  let runtimeGqlSpy: MockedObject<ExecuteRuntimeQueryDtoGQL>;
  let streamDataGqlSpy: MockedObject<ExecuteStreamDataQueryDtoGQL>;
  let persistentQueriesGqlSpy: MockedObject<GetSystemPersistentQueriesDtoGQL>;
  let resolveSeriesGqlSpy: MockedObject<ResolveSeriesQueryDtoGQL>;
  let queryArchiveGqlSpy: MockedObject<GetStreamDataQueryArchiveDtoGQL>;
  let downsampleGqlSpy: MockedObject<TransientDownsamplingDtoGQL>;
  let entitiesGqlSpy: MockedObject<GetEntitiesByCkTypeDtoGQL>;

  function makeApolloResult(data: unknown): {
    data: unknown;
    loading: false;
    networkStatus: 7;
  } {
    return { data, loading: false, networkStatus: 7 };
  }

  beforeEach(() => {
    runtimeGqlSpy = {
      fetch: vi.fn().mockName('ExecuteRuntimeQueryDtoGQL.fetch')
    } as unknown as MockedObject<ExecuteRuntimeQueryDtoGQL>;
    streamDataGqlSpy = {
      fetch: vi.fn().mockName('ExecuteStreamDataQueryDtoGQL.fetch')
    } as unknown as MockedObject<ExecuteStreamDataQueryDtoGQL>;
    persistentQueriesGqlSpy = {
      fetch: vi.fn().mockName('GetSystemPersistentQueriesDtoGQL.fetch')
    } as unknown as MockedObject<GetSystemPersistentQueriesDtoGQL>;
    resolveSeriesGqlSpy = {
      fetch: vi.fn().mockName('ResolveSeriesQueryDtoGQL.fetch')
    } as unknown as MockedObject<ResolveSeriesQueryDtoGQL>;
    queryArchiveGqlSpy = {
      fetch: vi.fn().mockName('GetStreamDataQueryArchiveDtoGQL.fetch')
    } as unknown as MockedObject<GetStreamDataQueryArchiveDtoGQL>;
    downsampleGqlSpy = {
      fetch: vi.fn().mockName('TransientDownsamplingDtoGQL.fetch')
    } as unknown as MockedObject<TransientDownsamplingDtoGQL>;
    entitiesGqlSpy = {
      fetch: vi.fn().mockName('GetEntitiesByCkTypeDtoGQL.fetch')
    } as unknown as MockedObject<GetEntitiesByCkTypeDtoGQL>;

    TestBed.configureTestingModule({
      providers: [
        // SECRET-safe attribute lists (AB#5542): the type's non-secret attributes.
        { provide: SecretSafeAttributeNamesService, useValue: { forCkType: vi.fn().mockResolvedValue(['name', 'value', 'groupKey']), restrict: vi.fn((_t: string, names: string[]) => Promise.resolve(names.filter((n) => !/password|secret/i.test(n)))) } },
        QueryExecutorService,
        { provide: ExecuteRuntimeQueryDtoGQL, useValue: runtimeGqlSpy },
        { provide: ExecuteStreamDataQueryDtoGQL, useValue: streamDataGqlSpy },
        { provide: GetSystemPersistentQueriesDtoGQL, useValue: persistentQueriesGqlSpy },
        { provide: ResolveSeriesQueryDtoGQL, useValue: resolveSeriesGqlSpy },
        { provide: GetStreamDataQueryArchiveDtoGQL, useValue: queryArchiveGqlSpy },
        { provide: TransientDownsamplingDtoGQL, useValue: downsampleGqlSpy },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: entitiesGqlSpy }
      ]
    });

    service = TestBed.inject(QueryExecutorService);
  });

  // ==========================================================================
  // executeRuntime
  // ==========================================================================

  describe('executeRuntime', () => {
    it('flattens cells.items into a flat QueryCell[] on the row', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: {
          runtimeQuery: {
            items: [{
              queryRtId: 'q1',
              associatedCkTypeId: 'OctoSdk/Customer',
              columns: [
                { attributePath: 'name', attributeValueType: 'String', aggregationType: null }
              ],
              rows: {
                totalCount: 1,
                pageInfo: { hasNextPage: false, endCursor: 'cursor-end' },
                items: [{
                  __typename: 'RtSimpleQueryRow',
                  rtId: 'rt-1',
                  ckTypeId: 'OctoSdk/Customer',
                  cells: { items: [{ attributePath: 'name', value: 'Acme' }] }
                }]
              }
            }]
          }
        }
      })) as never);

      const result = await firstValueFrom(service.executeRuntime('q1'));

      expect(result.family).toBe('runtime');
      expect(result.totalCount).toBe(1);
      expect(result.hasNextPage).toBe(false);
      expect(result.endCursor).toBe('cursor-end');
      expect(result.columns).toEqual([
        { attributePath: 'name', attributeValueType: 'String', aggregationType: null }
      ]);
      expect(result.rows.length).toBe(1);
      expect(result.rows[0].__typename).toBe('RtSimpleQueryRow');
      expect(result.rows[0].rtId).toBe('rt-1');
      // The key invariant: cells is a flat array, not a connection
      expect(result.rows[0].cells).toEqual([{ attributePath: 'name', value: 'Acme' }]);
    });

    it('returns an empty result when the query item is missing', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeQuery: { items: [] } }
      })) as never);

      const result = await firstValueFrom(service.executeRuntime('q-missing'));

      expect(result.family).toBe('runtime');
      expect(result.rows).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(result.hasNextPage).toBe(false);
    });

    it('uses cache-first by default and network-only on forceRefresh', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({ runtime: { runtimeQuery: { items: [] } } })) as never);

      await firstValueFrom(service.executeRuntime('q1'));
      const firstOpts = vi.mocked(runtimeGqlSpy.fetch).mock.lastCall![0] as Record<string, unknown>;
      expect(firstOpts['fetchPolicy']).toBe('cache-first');

      await firstValueFrom(service.executeRuntime('q1', { forceRefresh: true }));
      const secondOpts = vi.mocked(runtimeGqlSpy.fetch).mock.lastCall![0] as Record<string, unknown>;
      expect(secondOpts['fetchPolicy']).toBe('network-only');
    });
  });

  // ==========================================================================
  // executeRuntime - bounded pages (AB#10754): the runtime query guard refuses
  // executeRuntimeQuery without `first` or above 1000 (ASSET1007 under Enforce).
  // ==========================================================================

  describe('executeRuntime bounded pages (AB#10754)', () => {
    const TOTAL = 2500;

    /** Variables of every captured executeRuntimeQuery request. */
    const sentVariables = (): Record<string, unknown>[] =>
      vi.mocked(runtimeGqlSpy.fetch).mock.calls.map(c => (c[0] as { variables: Record<string, unknown> }).variables);

    /** A server double that answers `first`/`after` like the asset repository: cursor = row offset. */
    function serveRows(total: number, overrides: { failOnPage?: number; noCursorOnPage?: number } = {}): void {
      let page = 0;
      runtimeGqlSpy.fetch.mockImplementation(((opts: { variables: { first?: number; after?: string } }) => {
        const current = page++;
        if (overrides.failOnPage === current) {
          return throwError(() => new Error('page failed'));
        }
        const first = opts.variables.first;
        if (first === undefined || first === null || first > 1000) {
          return throwError(() => new Error('ASSET1007'));
        }
        const start = opts.variables.after ? Number(opts.variables.after) : 0;
        const end = Math.min(start + first, total);
        const hasNextPage = end < total;
        return of(makeApolloResult({
          runtime: {
            runtimeQuery: {
              items: [{
                queryRtId: 'q-big',
                associatedCkTypeId: 'Test/Meter',
                columns: [{ attributePath: 'value', attributeValueType: 'Int', aggregationType: null }],
                rows: {
                  totalCount: total,
                  pageInfo: {
                    hasNextPage,
                    endCursor: overrides.noCursorOnPage === current ? null : String(end)
                  },
                  items: Array.from({ length: end - start }, (_, i) => ({
                    __typename: 'RtSimpleQueryRow',
                    rtId: `rt-${start + i}`,
                    ckTypeId: 'Test/Meter',
                    cells: { items: [{ attributePath: 'value', value: start + i }] }
                  }))
                }
              }]
            }
          }
        }));
      }) as never);
    }

    it('(a) sends a bounded first on every request when the caller passes none', async () => {
      serveRows(10);

      await firstValueFrom(service.executeRuntime('q-big'));

      const vars = sentVariables();
      expect(vars.length).toBeGreaterThan(0);
      for (const v of vars) {
        expect(v['first']).toBeDefined();
        expect(v['first']).toBeGreaterThanOrEqual(1);
        expect(v['first']).toBeLessThanOrEqual(1000);
      }
    });

    it('returns the same 10 rows and totalCount in one request for a small query', async () => {
      serveRows(10);

      const result = await firstValueFrom(service.executeRuntime('q-big'));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(result.rows.map(r => r.rtId)).toEqual(Array.from({ length: 10 }, (_, i) => `rt-${i}`));
      expect(result.totalCount).toBe(10);
      expect(result.hasNextPage).toBe(false);
      expect(result.columns).toEqual([{ attributePath: 'value', attributeValueType: 'Int', aggregationType: null }]);
      expect(result.queryRtId).toBe('q-big');
      expect(result.associatedCkTypeId).toBe('Test/Meter');
    });

    it('(b) reads 2500 rows in 3 pages with chained after and returns all of them', async () => {
      serveRows(TOTAL);

      const result = await firstValueFrom(service.executeRuntime('q-big', { fieldFilter: null, scopeRtIds: ['a'] }));

      const vars = sentVariables();
      expect(vars.map(v => v['first'])).toEqual([1000, 1000, 1000]);
      expect(vars.map(v => v['after'])).toEqual([undefined, '1000', '2000']);
      // Every page keeps the caller's scope filter.
      for (const v of vars) {
        expect(v['fieldFilter']).toEqual([{ attributePath: 'rtId', operator: FieldFilterOperatorsDto.InDto, comparisonValue: ['a'] }]);
      }
      expect(result.rows.length).toBe(TOTAL);
      expect(result.rows[0].rtId).toBe('rt-0');
      expect(result.rows[TOTAL - 1].rtId).toBe(`rt-${TOTAL - 1}`);
      expect(result.rows[1500].cells).toEqual([{ attributePath: 'value', value: 1500 }]);
      expect(result.totalCount).toBe(TOTAL);
      expect(result.hasNextPage).toBe(false);
    });

    it('reads all pages through execute() and executeWithProbeWindow() as well', async () => {
      serveRows(TOTAL);
      const viaExecute = await firstValueFrom(service.execute('runtime', 'q-big'));
      expect(viaExecute.rows.length).toBe(TOTAL);

      vi.mocked(runtimeGqlSpy.fetch).mockClear();
      serveRows(TOTAL);
      const viaProbe = await service.executeWithProbeWindow('runtime', 'q-big', {}, { from: new Date(0), to: new Date(1) });
      expect(viaProbe.rows.length).toBe(TOTAL);
      expect(sentVariables().every(v => typeof v['first'] === 'number' && (v['first'] as number) <= 1000)).toBe(true);
    });

    it('(c) clamps a caller first of 5000, 0, a negative value and NaN to 1000 and reads one page', async () => {
      for (const requested of [5000, 0, -5, Number.NaN]) {
        vi.mocked(runtimeGqlSpy.fetch).mockClear();
        serveRows(TOTAL);

        const result = await firstValueFrom(service.executeRuntime('q-big', { first: requested }));

        expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
        expect(sentVariables()[0]['first']).toBe(1000);
        expect(result.rows.length).toBe(1000);
        expect(result.hasNextPage).toBe(true);
        expect(result.endCursor).toBe('1000');
        expect(result.totalCount).toBe(TOTAL);
      }
    });

    it('keeps a caller page (first + after) as one request with the cursor passed through', async () => {
      serveRows(TOTAL);

      const result = await firstValueFrom(service.executeRuntime('q-big', { first: 25, after: '100' }));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(sentVariables()[0]).toEqual(expect.objectContaining({ first: 25, after: '100' }));
      expect(result.rows.map(r => r.rtId)).toEqual(Array.from({ length: 25 }, (_, i) => `rt-${100 + i}`));
      expect(result.hasNextPage).toBe(true);
      expect(result.endCursor).toBe('125');
    });

    it('(d) rejects when a later page fails - never a partial result', async () => {
      serveRows(TOTAL, { failOnPage: 1 });

      await expect(firstValueFrom(service.executeRuntime('q-big'))).rejects.toThrow('page failed');
    });

    it('(d) rejects when a page says there is more but carries no new cursor', async () => {
      serveRows(TOTAL, { noCursorOnPage: 1 });

      await expect(firstValueFrom(service.executeRuntime('q-big'))).rejects.toThrow(/no new cursor/);
    });

    it('(d) rejects when the query item disappears on a later page', async () => {
      serveRows(TOTAL);
      const firstPage = runtimeGqlSpy.fetch.getMockImplementation()!;
      let call = 0;
      runtimeGqlSpy.fetch.mockImplementation(((opts: never) => call++ === 0
        ? firstPage(opts)
        : of(makeApolloResult({ runtime: { runtimeQuery: { items: [] } } }))) as never);

      await expect(firstValueFrom(service.executeRuntime('q-big'))).rejects.toThrow(/lost its connection/);
    });

    it('(d) rejects when a later page has the query item but no rows connection (null or missing)', async () => {
      for (const rows of [null, undefined]) {
        vi.mocked(runtimeGqlSpy.fetch).mockReset();
        serveRows(TOTAL);
        const firstPage = runtimeGqlSpy.fetch.getMockImplementation()!;
        let call = 0;
        runtimeGqlSpy.fetch.mockImplementation(((opts: never) => call++ === 0
          ? firstPage(opts)
          : of(makeApolloResult({
            runtime: { runtimeQuery: { items: [{ queryRtId: 'q-big', associatedCkTypeId: 'Test/Meter', columns: [], rows }] } }
          }))) as never);

        await expect(firstValueFrom(service.executeRuntime('q-big'))).rejects.toThrow(/lost its connection/);
      }
    });

    it('keeps an empty result when the first page has the query item but no rows connection', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeQuery: { items: [{ queryRtId: 'q-empty', associatedCkTypeId: 'Test/Meter', columns: [], rows: null }] } }
      })) as never);

      const result = await firstValueFrom(service.executeRuntime('q-empty'));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(result.rows).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(result.hasNextPage).toBe(false);
      expect(result.queryRtId).toBe('q-empty');
    });

    it('(e) leaves executeStreamData variables unchanged (first stays as the caller passed it)', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({ streamData: { streamDataQuery: { items: [] } } })) as never);

      await firstValueFrom(service.executeStreamData('sd-1'));
      const withoutFirst = (vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as { variables: Record<string, unknown> }).variables;
      expect(withoutFirst['first']).toBeUndefined();
      expect(withoutFirst['after']).toBeUndefined();

      await firstValueFrom(service.executeStreamData('sd-1', { first: 5000, after: 'c' }));
      const withFirst = (vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as { variables: Record<string, unknown> }).variables;
      expect(withFirst['first']).toBe(5000);
      expect(withFirst['after']).toBe('c');
      expect(runtimeGqlSpy.fetch).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // executeStreamData
  // ==========================================================================

  describe('executeStreamData', () => {
    it('lifts timestamp / rtWellKnownName / change dates onto the row', async () => {
      const ts = new Date('2026-06-24T12:00:00Z');
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: {
          streamDataQuery: {
            items: [{
              queryRtId: 'sd-q-1',
              associatedCkTypeId: 'Basic.Energy/EnergyMeasurement',
              columns: [
                { attributePath: 'amount_value', attributeValueType: 'Double', aggregationType: null }
              ],
              rows: {
                totalCount: 1,
                pageInfo: { hasNextPage: false, endCursor: null },
                items: [{
                  __typename: 'StreamDataQueryRow',
                  rtId: 'rt-sd-1',
                  ckTypeId: { fullName: 'Basic.Energy/EnergyMeasurement' },
                  timestamp: ts,
                  rtWellKnownName: 'meter-A',
                  rtCreationDateTime: ts,
                  rtChangedDateTime: ts,
                  cells: { items: [{ attributePath: 'amount_value', value: 42.5 }] }
                }]
              }
            }]
          }
        }
      })) as never);

      const result = await firstValueFrom(service.executeStreamData('sd-q-1'));

      expect(result.family).toBe('streamData');
      expect(result.rows.length).toBe(1);
      const row = result.rows[0];
      expect(row.timestamp).toBe(ts);
      expect(row.rtWellKnownName).toBe('meter-A');
      expect(row.rtCreationDateTime).toBe(ts);
      expect(row.rtChangedDateTime).toBe(ts);
      // ckTypeId comes through as the unwrapped string regardless of nested DTO
      expect(row.ckTypeId).toBe('Basic.Energy/EnergyMeasurement');
      expect(row.cells).toEqual([{ attributePath: 'amount_value', value: 42.5 }]);
    });

    it('defaults __typename to StreamDataQueryRow when the backend omits it', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: {
          streamDataQuery: {
            items: [{
              queryRtId: 'q', associatedCkTypeId: null, columns: [],
              rows: {
                totalCount: 1, pageInfo: { hasNextPage: false, endCursor: null },
                items: [{ rtId: 'r', ckTypeId: null, timestamp: null, cells: { items: [] } }]
              }
            }]
          }
        }
      })) as never);

      const result = await firstValueFrom(service.executeStreamData('q'));
      expect(result.rows[0].__typename).toBe('StreamDataQueryRow');
    });

    it('omits the `arg` GraphQL variable when no streamDataArgs are supplied', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.executeStreamData('q'));

      const opts = vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as {
        variables: Record<string, unknown>;
      };
      expect(opts.variables['arg']).toBeUndefined();
    });

    it('sends the `arg` with caller-provided from/to/limit + default queryMode', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      const from = new Date('2026-01-01T00:00:00Z');
      const to = new Date('2026-12-31T23:59:59Z');
      await firstValueFrom(service.executeStreamData('q', {
        streamDataArgs: { from, to, limit: 100 }
      }));

      const opts = vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as {
        variables: Record<string, unknown>;
      };
      const arg = opts.variables['arg'] as Record<string, unknown>;
      expect(arg).toBeDefined();
      expect(arg['from']).toBe(from);
      expect(arg['to']).toBe(to);
      expect(arg['limit']).toBe(100);
      // queryMode defaults to Default because the GraphQL schema marks it NonNull —
      // the backend ignores it on dispatch (see AB#4235), but we still must send it.
      expect(arg['queryMode']).toBe(QueryModeDto.DefaultDto);
    });

    it('preserves a caller-provided queryMode override on the arg', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.executeStreamData('q', {
        streamDataArgs: { limit: 50, queryMode: QueryModeDto.DownsamplingDto }
      }));

      const opts = vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as {
        variables: Record<string, unknown>;
      };
      const arg = opts.variables['arg'] as Record<string, unknown>;
      expect(arg['queryMode']).toBe(QueryModeDto.DownsamplingDto);
    });
  });

  // ==========================================================================
  // fetchStreamDataColumns — column metadata for config pickers (AB#7921)
  // ==========================================================================

  describe('fetchStreamDataColumns (AB#7921)', () => {
    const window = { from: new Date('2026-10-30T00:00:00Z'), to: new Date('2026-10-31T00:00:00Z') };
    const integralColumn = { attributePath: 'importpower_integral', attributeValueType: 'DOUBLE', aggregationType: 'INTEGRAL' };
    const withColumns = (columns: unknown[]) => of(makeApolloResult({
      streamData: {
        streamDataQuery: {
          items: [{
            queryRtId: 'q', associatedCkTypeId: null, columns,
            rows: { totalCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, items: [] }
          }]
        }
      }
    }));
    const argOfCall = (n: number) =>
      (vi.mocked(streamDataGqlSpy.fetch).mock.calls[n][0] as { variables: Record<string, unknown> }).variables['arg'] as Record<string, unknown> | undefined;

    it('lists the columns of a query that runs with its own window, in one call', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(withColumns([{ attributePath: 'activepower_sum', attributeValueType: 'DOUBLE', aggregationType: 'SUM' }]) as never);

      const columns = await service.fetchStreamDataColumns('q', window);

      expect(columns.map(c => c.attributePath)).toEqual(['activepower_sum']);
      expect(streamDataGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(argOfCall(0)).toBeUndefined();
    });

    it('retries with the given window when the query refuses to run without from/to (Integral)', async () => {
      streamDataGqlSpy.fetch
        .mockReturnValueOnce(throwError(() => new Error('Integral over a raw archive requires From and To')) as never)
        .mockReturnValueOnce(withColumns([integralColumn]) as never);

      const columns = await service.fetchStreamDataColumns('q', window);

      expect(columns).toEqual([integralColumn]);
      expect(streamDataGqlSpy.fetch).toHaveBeenCalledTimes(2);
      expect(argOfCall(1)).toMatchObject({ from: window.from, to: window.to });
    });

    it('retries with the given window when the first call returns no columns', async () => {
      streamDataGqlSpy.fetch
        .mockReturnValueOnce(of(makeApolloResult({ streamData: { streamDataQuery: null } })) as never)
        .mockReturnValueOnce(withColumns([integralColumn]) as never);

      const columns = await service.fetchStreamDataColumns('q', window);

      expect(columns).toEqual([integralColumn]);
      expect(argOfCall(1)).toMatchObject({ from: window.from, to: window.to });
    });

    // AB#7985: the window-less probe fails by design for an Integral query; that failure
    // must not reach the global error link (toast) when the windowed retry succeeds.
    const contextOfCall = (n: number) =>
      (vi.mocked(streamDataGqlSpy.fetch).mock.calls[n][0] as { context?: Record<string, unknown> }).context;
    const isToastSuppressed = (context: Record<string, unknown> | undefined) =>
      OctoErrorLink.isSilent({ getContext: () => context ?? {} } as never);

    it('sends the window-less probe silently, so its failure raises no error toast when the retry succeeds (AB#7985)', async () => {
      streamDataGqlSpy.fetch
        .mockReturnValueOnce(throwError(() => new Error('Integral over a raw archive requires From and To')) as never)
        .mockReturnValueOnce(withColumns([integralColumn]) as never);

      const columns = await service.fetchStreamDataColumns('q', window);

      expect(columns).toEqual([integralColumn]);
      expect(isToastSuppressed(contextOfCall(0))).toBe(true);
    });

    it('lets the error of the windowed retry reach the global error handler (AB#7985)', async () => {
      streamDataGqlSpy.fetch
        .mockReturnValueOnce(throwError(() => new Error('probe')) as never)
        .mockReturnValueOnce(throwError(() => new Error('boom')) as never);

      await expect(service.fetchStreamDataColumns('q', window)).rejects.toThrow('boom');
      expect(isToastSuppressed(contextOfCall(1))).toBe(false);
    });

    it('keeps ordinary query executions toasting their errors (AB#7985)', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(withColumns([]) as never);

      await firstValueFrom(service.executeStreamData('q', { first: 1 }));

      expect(isToastSuppressed(contextOfCall(0))).toBe(false);
    });

    it('rejects when the windowed retry fails too', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(throwError(() => new Error('boom')) as never);

      await expect(service.fetchStreamDataColumns('q', window)).rejects.toThrow('boom');
    });
  });

  describe('page-out-of-range opt-out (AB#8805)', () => {
    const contextOf = (spy: { fetch: unknown }) =>
      (vi.mocked(spy.fetch as (o: unknown) => unknown).mock.calls.at(-1)![0] as { context?: Record<string, unknown> }).context;
    const empty = of(makeApolloResult({ runtime: { runtimeQuery: { items: [] } }, streamData: { streamDataQuery: { items: [] } } }));

    it('passes the opt-out to a runtime query only when asked', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(empty as never);

      await firstValueFrom(service.executeRuntime('q', { handlesPageOutOfRange: true }));
      expect(OctoErrorLink.handlesPageOutOfRange({ getContext: () => contextOf(runtimeGqlSpy) ?? {} } as never)).toBe(true);

      await firstValueFrom(service.executeRuntime('q', {}));
      expect(contextOf(runtimeGqlSpy)).toBeUndefined();
    });

    it('keeps silentErrors a stream-data-only option on the runtime path', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(empty as never);

      await firstValueFrom(service.executeRuntime('q', { silentErrors: true }));

      expect(contextOf(runtimeGqlSpy)).toBeUndefined();
    });

    it('passes the opt-out to a stream-data query and combines it with silentErrors', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(empty as never);

      await firstValueFrom(service.executeStreamData('q', { handlesPageOutOfRange: true }));
      expect(contextOf(streamDataGqlSpy)).toEqual({ [OCTO_HANDLES_PAGE_OUT_OF_RANGE]: true });

      await firstValueFrom(service.executeStreamData('q', { handlesPageOutOfRange: true, silentErrors: true }));
      expect(contextOf(streamDataGqlSpy)).toEqual({ [OCTO_HANDLES_PAGE_OUT_OF_RANGE]: true, [OCTO_SILENT_ERRORS]: true });
    });
  });

  // ==========================================================================
  // execute() — family dispatch
  // ==========================================================================

  describe('execute', () => {
    it('dispatches to the runtime path when family is "runtime"', async () => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute('runtime', 'q'));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(streamDataGqlSpy.fetch).not.toHaveBeenCalled();
    });

    it('dispatches to the streamData path when family is "streamData"', async () => {
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute('streamData', 'q'));

      expect(streamDataGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(runtimeGqlSpy.fetch).not.toHaveBeenCalled();
    });

    it('looks up the family from systemPersistentQuery when family is undefined', async () => {
      persistentQueriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: {
          systemPersistentQuery: {
            items: [{ ckTypeId: 'System.Query/SimpleSdQuery' }]
          }
        }
      })) as never);
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute(undefined, 'q-legacy'));

      expect(persistentQueriesGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(streamDataGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(runtimeGqlSpy.fetch).not.toHaveBeenCalled();
    });

    it('caches the resolved family per queryRtId — second call skips the lookup', async () => {
      persistentQueriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { systemPersistentQuery: { items: [{ ckTypeId: 'System.Query/SimpleSdQuery' }] } }
      })) as never);
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute(undefined, 'q-cached'));
      await firstValueFrom(service.execute(undefined, 'q-cached'));

      expect(persistentQueriesGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(streamDataGqlSpy.fetch).toHaveBeenCalledTimes(2);
    });

    it('falls back to "runtime" when the family lookup throws', async () => {
      persistentQueriesGqlSpy.fetch.mockReturnValue(throwError(() => new Error('network')) as never);
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute(undefined, 'q-unknown'));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(streamDataGqlSpy.fetch).not.toHaveBeenCalled();
    });

    it('falls back to "runtime" when the lookup returns an unclassifiable type', async () => {
      persistentQueriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { systemPersistentQuery: { items: [{ ckTypeId: 'System.Query/Legacy' }] } }
      })) as never);
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeQuery: { items: [] } }
      })) as never);

      await firstValueFrom(service.execute(undefined, 'q-legacy'));

      expect(runtimeGqlSpy.fetch).toHaveBeenCalledTimes(1);
      expect(streamDataGqlSpy.fetch).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Entity-selector scope (AB#7725): restricted on the server, both families
  // ==========================================================================

  describe('scopeRtIds (AB#7725)', () => {
    const runtimeVariables = (): Record<string, unknown> =>
      (vi.mocked(runtimeGqlSpy.fetch).mock.lastCall![0] as { variables: Record<string, unknown> }).variables;
    const streamDataVariables = (): Record<string, unknown> =>
      (vi.mocked(streamDataGqlSpy.fetch).mock.lastCall![0] as { variables: Record<string, unknown> }).variables;
    const SITE_FILTER = { attributePath: 'name', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: 'North' };
    const SCOPE_FILTER = { attributePath: 'rtId', operator: FieldFilterOperatorsDto.InDto, comparisonValue: ['dev-1', 'dev-2'] };

    beforeEach(() => {
      runtimeGqlSpy.fetch.mockReturnValue(of(makeApolloResult({ runtime: { runtimeQuery: { items: [] } } })) as never);
      streamDataGqlSpy.fetch.mockReturnValue(of(makeApolloResult({ streamData: { streamDataQuery: { items: [] } } })) as never);
    });

    it('adds `rtId IN (scope)` to a runtime query, AND-combined after the widget filters', async () => {
      await firstValueFrom(service.execute('runtime', 'q', { fieldFilter: [SITE_FILTER], scopeRtIds: ['dev-1', 'dev-2'] }));

      expect(runtimeVariables()['fieldFilter']).toEqual([SITE_FILTER, SCOPE_FILTER]);
    });

    it('adds `rtId IN (scope)` to a runtime query without widget filters', async () => {
      await firstValueFrom(service.executeRuntime('q', { scopeRtIds: ['dev-1', 'dev-2'] }));

      expect(runtimeVariables()['fieldFilter']).toEqual([SCOPE_FILTER]);
    });

    it('applies the runtime scope after a legacy family lookup (no queryFamily on the config)', async () => {
      persistentQueriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { systemPersistentQuery: { items: [{ ckTypeId: 'System/GroupingAggregationRtQuery' }] } }
      })) as never);

      await firstValueFrom(service.execute(undefined, 'q-grouping', { scopeRtIds: ['dev-1', 'dev-2'] }));

      expect(runtimeVariables()['fieldFilter']).toEqual([SCOPE_FILTER]);
    });

    it('leaves the runtime filters unchanged without a scope (unbound widget)', async () => {
      await firstValueFrom(service.execute('runtime', 'q', { fieldFilter: [SITE_FILTER] }));
      expect(runtimeVariables()['fieldFilter']).toEqual([SITE_FILTER]);

      await firstValueFrom(service.execute('runtime', 'q', { scopeRtIds: [] }));
      expect(runtimeVariables()['fieldFilter']).toBeUndefined();
    });

    it('does not mutate the caller\'s filter array', async () => {
      const filters = [SITE_FILTER];

      await firstValueFrom(service.execute('runtime', 'q', { fieldFilter: filters, scopeRtIds: ['dev-1'] }));

      expect(filters).toEqual([SITE_FILTER]);
    });

    it('sends the scope as `arg.rtIds` to a stream-data query (grouping/aggregation alike)', async () => {
      await firstValueFrom(service.execute('streamData', 'q', { scopeRtIds: ['dev-1', 'dev-2'] }));

      const vars = streamDataVariables();
      expect((vars['arg'] as Record<string, unknown>)['rtIds']).toEqual(['dev-1', 'dev-2']);
      expect(vars['fieldFilter']).toBeUndefined();
    });

    it('keeps caller-provided `streamDataArgs.rtIds` for stream data', async () => {
      await firstValueFrom(service.execute('streamData', 'q', {
        streamDataArgs: { rtIds: ['dev-1'] },
        scopeRtIds: ['dev-1', 'dev-2']
      }));

      expect((streamDataVariables()['arg'] as Record<string, unknown>)['rtIds']).toEqual(['dev-1']);
    });
  });

  // ==========================================================================
  // resolveSeriesQuery (AB#4290)
  // ==========================================================================
  describe('resolveSeriesQuery', () => {
    const input = {
      baseArchiveRtId: 'base-1',
      from: new Date('2025-01-01T00:00:00Z'),
      to: new Date('2026-01-01T00:00:00Z'),
      targetPoints: 600,
      requiredAggregation: CkRollupFunctionDto.SumDto,
      sourcePath: 'Amount.Value'
    };

    it('maps the backend routing decision to a flat result', async () => {
      resolveSeriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: {
          resolveSeriesQuery: {
            archiveRtId: 'rollup-1h',
            effectiveBucketMs: 52560000,
            points: 600,
            reducingFunction: CkRollupFunctionDto.SumDto,
            signal: SeriesResolutionSignalDto.OkDto,
            actualPoints: null,
            diagnostic: null
          }
        }
      })) as ReturnType<typeof resolveSeriesGqlSpy.fetch>);

      const result = await service.resolveSeriesQuery(input);

      expect(result).not.toBeNull();
      expect(result!.archiveRtId).toBe('rollup-1h');
      expect(result!.points).toBe(600);
      expect(result!.reducingFunction).toBe(CkRollupFunctionDto.SumDto);
      expect(result!.signal).toBe(SeriesResolutionSignalDto.OkDto);
    });

    it('passes the coverage signal through unchanged (AB#5157)', async () => {
      const diagnostic = 'Skipped rollup-15m: no measured coverage in the requested window.';
      resolveSeriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: {
          resolveSeriesQuery: {
            archiveRtId: 'rollup-1d',
            effectiveBucketMs: 86400000,
            points: 365,
            reducingFunction: CkRollupFunctionDto.SumDto,
            signal: SeriesResolutionSignalDto.CoverageLimitedDto,
            actualPoints: 365,
            diagnostic,
            finerRungAvailableFrom: '2026-06-01T00:00:00Z'
          }
        }
      })) as ReturnType<typeof resolveSeriesGqlSpy.fetch>);

      const result = await service.resolveSeriesQuery(input);

      expect(result!.signal).toBe(SeriesResolutionSignalDto.CoverageLimitedDto);
      expect(result!.actualPoints).toBe(365);
      expect(result!.diagnostic).toBe(diagnostic);
      expect(result!.finerRungAvailableFrom).toBe('2026-06-01T00:00:00Z');
    });

    it('returns null when StreamData is not enabled (no decision)', async () => {
      resolveSeriesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { resolveSeriesQuery: null }
      })) as ReturnType<typeof resolveSeriesGqlSpy.fetch>);

      const result = await service.resolveSeriesQuery(input);

      expect(result).toBeNull();
    });
  });

  // ==========================================================================
  // Resolution-aware routing (AB#4290): archive lookup, transient downsample, labels
  // ==========================================================================
  describe('resolution-aware routing (AB#4290)', () => {
    it('fetchQueryArchive returns the base archive rtId and ck type without executing the query', async () => {
      queryArchiveGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [{ queryRtId: 'q1', associatedCkTypeId: 'Basic.Energy/EnergyMeasurement', archiveRtId: 'base-1' }] } }
      })) as ReturnType<typeof queryArchiveGqlSpy.fetch>);

      const info = await service.fetchQueryArchive('q1');

      expect(info).toEqual({ archiveRtId: 'base-1', ckTypeId: 'Basic.Energy/EnergyMeasurement', rtIds: null });
    });

    it('fetchQueryArchive surfaces the persisted RtIds pin from the runtime entity (AB#4818)', async () => {
      queryArchiveGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [{ queryRtId: 'q1', associatedCkTypeId: 'Basic.Energy/EnergyMeasurement', archiveRtId: 'base-1' }] } },
        runtime: { systemSimpleSdQuery: { items: [{ rtId: 'q1', rtIds: ['sensor-1', 'sensor-2'] }] } }
      })) as ReturnType<typeof queryArchiveGqlSpy.fetch>);

      const info = await service.fetchQueryArchive('q1');

      expect(info?.rtIds).toEqual(['sensor-1', 'sensor-2']);
    });

    it('fetchQueryArchive maps an empty RtIds pin to null (no scope)', async () => {
      queryArchiveGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [{ queryRtId: 'q1', associatedCkTypeId: null, archiveRtId: 'base-1' }] } },
        runtime: { systemSimpleSdQuery: { items: [{ rtId: 'q1', rtIds: [] }] } }
      })) as ReturnType<typeof queryArchiveGqlSpy.fetch>);

      const info = await service.fetchQueryArchive('q1');

      expect(info?.rtIds).toBeNull();
    });

    it('fetchQueryArchive returns null when the query has no archive', async () => {
      queryArchiveGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { streamDataQuery: { items: [] } }
      })) as ReturnType<typeof queryArchiveGqlSpy.fetch>);

      expect(await service.fetchQueryArchive('missing')).toBeNull();
    });

    it('downsampleByArchive sends one column path with the reducer + scope and flattens the rows', async () => {
      downsampleGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        streamData: { transientStreamDataQuery: { downsampling: { items: [{ rows: { totalCount: 1, items: [
          { rtId: '0', timestamp: '2026-01-01T00:00:00Z', cells: { items: [{ attributePath: 'amountvalue_sum', value: 42 }] } }
        ] } }] } } }
      })) as ReturnType<typeof downsampleGqlSpy.fetch>);

      const rows = await service.downsampleByArchive({
        archiveRtId: 'rollup-1', from: new Date('2026-01-01T00:00:00Z'), to: new Date('2026-12-31T00:00:00Z'),
        limit: 600, sourcePath: 'Amount.Value', aggregation: 'SUM', rtIds: ['em-1']
      });

      const options = vi.mocked(downsampleGqlSpy.fetch).mock.lastCall![0] as {
        variables: Record<string, unknown>;
      };
      expect(options.variables['columnPaths']).toEqual([{ attributePath: 'Amount.Value', aggregationType: 'SUM' }]);
      expect(options.variables['rtIds']).toEqual(['em-1']);
      expect(rows.length).toBe(1);
      expect(rows[0].cells).toEqual([{ attributePath: 'amountvalue_sum', value: 42 }]);
    });

    it('fetchSeriesLabels maps the archive-column series field to the CK attribute (obis_code → obisCode)', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(makeApolloResult({
        runtime: { runtimeEntities: { items: [{ attributes: { items: [
          { attributeName: 'obisCode', value: '1-1:1.9.0 P.01' },
          { attributeName: 'amount', value: 5 }
        ] } }] } }
      })) as ReturnType<typeof entitiesGqlSpy.fetch>);

      const labels = await service.fetchSeriesLabels('Basic.Energy/EnergyMeasurement', ['em-1'], 'obis_code');

      expect(labels.get('em-1')).toBe('1-1:1.9.0 P.01');
    });
  });

  describe('fetchEntityGroups (AB#4714)', () => {
    // Domain-neutral fixtures: the mechanism buckets by whatever `groupField` is configured.
    const entities = (rows: {
      rtId: string;
      group: string | null;
    }[]) => makeApolloResult({
      runtime: { runtimeEntities: { totalCount: rows.length, items: rows.map(r => ({
        rtId: r.rtId,
        attributes: { items: r.group == null ? [] : [{ attributeName: 'category', value: r.group }] }
      })) } }
    });

    it('buckets source rtIds by the group attribute (many sources → few groups)', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(entities([
        { rtId: 's1', group: 'A' },
        { rtId: 's2', group: 'A' },
        { rtId: 's3', group: 'B' }
      ])) as ReturnType<typeof entitiesGqlSpy.fetch>);

      const groups = await service.fetchEntityGroups('Test/Type', 'category', undefined);

      expect(groups.size).toBe(2);
      expect(groups.get('A')).toEqual(['s1', 's2']);
      expect(groups.get('B')).toEqual(['s3']);
    });

    it('matches the group field canonically (case / non-alphanumerics ignored)', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(entities([{ rtId: 's1', group: 'A' }])) as ReturnType<typeof entitiesGqlSpy.fetch>);

      // Configured field 'cate_gory' resolves to the CK attribute 'category'.
      const groups = await service.fetchEntityGroups('Test/Type', 'Cate_Gory');

      expect(groups.get('A')).toEqual(['s1']);
    });

    it('restricts to a caller scope and drops entities with no group value', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(entities([
        { rtId: 's1', group: 'A' },
        { rtId: 's2', group: 'A' },
        { rtId: 's3', group: null }
      ])) as ReturnType<typeof entitiesGqlSpy.fetch>);

      const groups = await service.fetchEntityGroups('Test/Type', 'category', ['s1']);

      expect(groups.size).toBe(1);
      expect(groups.get('A')).toEqual(['s1']);
    });

    it('sends the scope to the server as an rtId IN field filter', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(entities([{ rtId: 'em-7001', group: 'A' }])) as ReturnType<typeof entitiesGqlSpy.fetch>);

      const groups = await service.fetchEntityGroups('Test/Type', 'category', ['em-7001']);

      const variables = (entitiesGqlSpy.fetch.mock.calls[0][0] as { variables: Record<string, unknown> }).variables;
      expect(variables['fieldFilters']).toEqual([
        { attributePath: 'rtId', operator: FieldFilterOperatorsDto.InDto, comparisonValue: ['em-7001'] }
      ]);
      expect(groups.get('A')).toEqual(['em-7001']);
    });

    it('sends no field filter without a scope', async () => {
      entitiesGqlSpy.fetch.mockReturnValue(of(entities([{ rtId: 's1', group: 'A' }])) as ReturnType<typeof entitiesGqlSpy.fetch>);

      await service.fetchEntityGroups('Test/Type', 'category');
      await service.fetchEntityGroups('Test/Type', 'category', []);

      for (const call of entitiesGqlSpy.fetch.mock.calls) {
        const variables = (call[0] as { variables: Record<string, unknown> }).variables;
        expect(variables['fieldFilters']).toBeUndefined();
      }
    });

    // AB#8907: a server fake that pages like the asset repository — `first` rows after the
    // `arrayconnection:<n>` cursor, `rtId IN` scope applied, and the page-size guard's refusal of
    // `first` above 1000 or an `rtId IN` request above 1000 ids.
    const pagingServer = (population: { rtId: string; group: string }[]) => {
      const requests: { first: number; after?: string; scope?: string[] }[] = [];
      entitiesGqlSpy.fetch.mockImplementation(((options: { variables: Record<string, unknown> }) => {
        const v = options.variables;
        const first = v['first'] as number;
        const after = v['after'] as string | undefined;
        const filters = v['fieldFilters'] as { comparisonValue: string[] }[] | undefined;
        const scope = filters?.[0]?.comparisonValue;
        requests.push({ first, after, scope });
        if (first > 1000 || (scope && scope.length > 1000)) {
          throw new Error('ASSET1007: the page-size guard refused the request');
        }
        const scoped = scope ? population.filter(p => scope.includes(p.rtId)) : population;
        const sorted = [...scoped].sort((a, b) => a.rtId.localeCompare(b.rtId));
        const start = after ? Number(atob(after).split(':')[1]) + 1 : 0;
        const items = sorted.slice(start, start + first).map(p => ({
          rtId: p.rtId, attributes: { items: [{ attributeName: 'category', value: p.group }] }
        }));
        return of(makeApolloResult({ runtime: { runtimeEntities: { totalCount: scoped.length, items } } }));
      }) as unknown as typeof entitiesGqlSpy.fetch);
      return requests;
    };
    const population = (n: number) => Array.from({ length: n }, (_, i) => ({
      rtId: `e${String(i).padStart(5, '0')}`,
      group: `G${i % 7}`
    }));
    const singleReadGroups = (rows: { rtId: string; group: string }[]) => {
      const map = new Map<string, string[]>();
      for (const r of [...rows].sort((a, b) => a.rtId.localeCompare(b.rtId))) {
        map.set(r.group, [...(map.get(r.group) ?? []), r.rtId]);
      }
      return map;
    };
    const sortedGroups = (groups: Map<string, string[]>) =>
      new Map([...groups.entries()].map(([k, ids]) => [k, [...ids].sort()]));

    it('reads 2500 entities in pages of at most 1000 and builds the same map as one unbounded read', async () => {
      const rows = population(2500);
      const requests = pagingServer(rows);

      const result = await service.fetchEntityGroupsWithInfo('Test/Type', 'category');

      expect(requests.map(r => r.first)).toEqual([1000, 1000, 1000]);
      expect(requests.every(r => r.first <= 1000)).toBe(true);
      expect(sortedGroups(result.groups)).toEqual(sortedGroups(singleReadGroups(rows)));
      const all = [...result.groups.values()].flat();
      expect(all.length).toBe(2500);
      expect(new Set(all).size).toBe(2500);
      expect(result).toMatchObject({ read: 2500, total: 2500, truncated: false });
    });

    it('needs one request below the page limit', async () => {
      const requests = pagingServer(population(300));

      const result = await service.fetchEntityGroupsWithInfo('Test/Type', 'category');

      expect(requests.length).toBe(1);
      expect(result.truncated).toBe(false);
    });

    it('stops at the cap of 5000 and reports the read as truncated', async () => {
      const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
      const requests = pagingServer(population(6200));

      const result = await service.fetchEntityGroupsWithInfo('Test/Type', 'category');

      expect(requests.length).toBe(5);
      expect(requests.every(r => r.first <= 1000)).toBe(true);
      expect(result).toMatchObject({ read: 5000, total: 6200, truncated: true });
      expect(warn).toHaveBeenCalled();
    });

    it('sends a scope of more than 1000 rtIds in blocks of at most 1000 with the same result as one scope', async () => {
      const rows = population(3000);
      const scope = rows.filter((_, i) => i % 2 === 0).map(r => r.rtId); // 1500 ids
      const requests = pagingServer(rows);

      const result = await service.fetchEntityGroupsWithInfo('Test/Type', 'category', scope);

      expect(requests.map(r => r.scope?.length)).toEqual([1000, 500]);
      const expected = singleReadGroups(rows.filter(r => scope.includes(r.rtId)));
      expect(sortedGroups(result.groups)).toEqual(sortedGroups(expected));
      expect(result).toMatchObject({ read: 1500, total: 1500, truncated: false });
    });

    it('counts a scope block the cap left unread towards the total', async () => {
      vi.spyOn(console, 'warn').mockReturnValue(undefined);
      const rows = population(6000);
      const requests = pagingServer(rows);

      const result = await service.fetchEntityGroupsWithInfo('Test/Type', 'category', rows.map(r => r.rtId));

      expect(requests.every(r => r.first <= 1000 && (r.scope?.length ?? 0) <= 1000)).toBe(true);
      expect(result).toMatchObject({ read: 5000, total: 6000, truncated: true });
    });

    it('fetchEntityGroups returns the groups of the paged read', async () => {
      pagingServer(population(1200));

      const groups = await service.fetchEntityGroups('Test/Type', 'category');

      expect([...groups.values()].flat().length).toBe(1200);
    });
  });
});
