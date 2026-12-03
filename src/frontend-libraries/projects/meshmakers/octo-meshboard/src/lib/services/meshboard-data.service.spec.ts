import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ASSOCIATION_HOP_SOURCE_BATCH, ASSOCIATION_HOP_TARGETS_PER_SOURCE, MeshBoardDataService } from './meshboard-data.service';
import { MeshBoardStateService } from './meshboard-state.service';
import { MeshBoardVariableService } from './meshboard-variable.service';
import { GetDashboardEntityDtoGQL } from '../graphQL/getDashboardEntity';
import { GetCkModelsWithStateDtoGQL } from '../graphQL/getCkModelsWithState';
import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';
import { GetAssociationTargetsDtoGQL } from '../graphQL/getAssociationTargets';
import { GetAssociationTargetRtIdsDtoGQL } from '../graphQL/getAssociationTargetRtIds';
import { QueryExecutorService, QueryExecutionResult } from './query-executor.service';
import { Apollo } from 'apollo-angular';
import { RuntimeEntityDataSource, StaticDataSource, PersistentQueryDataSource, AggregationQuery, ConstructionKitQueryDataSource, RepeaterQueryDataSource, MeshBoardVariable, RuntimeEntityData } from '../models/meshboard.models';
import { FieldFilterOperatorsDto, GraphDirectionDto } from '@meshmakers/octo-services';

describe('MeshBoardDataService', () => {
  let service: MeshBoardDataService;
  let getDashboardEntityGQLSpy: MockedObject<GetDashboardEntityDtoGQL>;
  let getCkModelsWithStateGQLSpy: MockedObject<GetCkModelsWithStateDtoGQL>;
  let getEntitiesByCkTypeGQLSpy: MockedObject<GetEntitiesByCkTypeDtoGQL>;
  let queryExecutorSpy: MockedObject<QueryExecutorService>;
  let apolloSpy: MockedObject<Apollo>;
  let stateServiceSpy: MockedObject<MeshBoardStateService>;
  let variableServiceSpy: MockedObject<MeshBoardVariableService>;

  /**
     * Helper that builds a `QueryExecutionResult` from a flat list of row objects
     * with cell entries, mirroring the runtime-query shape the service used to
     * consume directly off the Apollo response. Keeps the existing test fixtures
     * compact after the executor refactor.
     */
  function runtimeResult(rows: {
    rtId?: string;
    ckTypeId?: string;
    cells: {
      attributePath: string;
      value: unknown;
    }[];
  }[], associatedCkTypeId?: string): QueryExecutionResult {
    return {
      family: 'runtime',
      queryRtId: null,
      associatedCkTypeId: associatedCkTypeId ?? null,
      columns: [],
      rows: rows.map(r => ({
        __typename: 'RtSimpleQueryRow',
        rtId: r.rtId ?? null,
        ckTypeId: r.ckTypeId ?? null,
        cells: r.cells
      })),
      totalCount: rows.length,
      hasNextPage: false,
      endCursor: null
    };
  }

  beforeEach(() => {
    getDashboardEntityGQLSpy = {
      fetch: vi.fn().mockName('GetDashboardEntityDtoGQL.fetch')
    } as unknown as MockedObject<GetDashboardEntityDtoGQL>;
    getCkModelsWithStateGQLSpy = {
      fetch: vi.fn().mockName('GetCkModelsWithStateDtoGQL.fetch')
    } as unknown as MockedObject<GetCkModelsWithStateDtoGQL>;
    getEntitiesByCkTypeGQLSpy = {
      fetch: vi.fn().mockName('GetEntitiesByCkTypeDtoGQL.fetch')
    } as unknown as MockedObject<GetEntitiesByCkTypeDtoGQL>;
    queryExecutorSpy = {
      execute: vi.fn().mockName('QueryExecutorService.execute'),
      executeRuntime: vi.fn().mockName('QueryExecutorService.executeRuntime'),
      executeStreamData: vi.fn().mockName('QueryExecutorService.executeStreamData'),
      resolveFamily: vi.fn().mockName('QueryExecutorService.resolveFamily').mockResolvedValue('runtime')
    } as unknown as MockedObject<QueryExecutorService>;
    apolloSpy = {
      query: vi.fn().mockName('Apollo.query')
    } as unknown as MockedObject<Apollo>;
    stateServiceSpy = {
      getVariables: vi.fn().mockName('MeshBoardStateService.getVariables'),
      resolveCurrentTimeRange: vi.fn().mockName('MeshBoardStateService.resolveCurrentTimeRange'),
      isStreamDataBlockedByHostTimeRange: vi.fn().mockName('MeshBoardStateService.isStreamDataBlockedByHostTimeRange').mockReturnValue(false)
    } as unknown as MockedObject<MeshBoardStateService>;
    variableServiceSpy = {
      convertToFieldFilterDto: vi.fn().mockName('MeshBoardVariableService.convertToFieldFilterDto')
    } as unknown as MockedObject<MeshBoardVariableService>;

    TestBed.configureTestingModule({
      providers: [
        // SECRET-safe attribute lists (AB#5542): the type's non-secret attributes.
        { provide: SecretSafeAttributeNamesService, useValue: { forCkType: vi.fn().mockResolvedValue(['name', 'value', 'groupKey']), restrict: vi.fn((_t: string, names: string[]) => Promise.resolve(names.filter((n) => !/password|secret/i.test(n)))) } },
        MeshBoardDataService,
        { provide: GetDashboardEntityDtoGQL, useValue: getDashboardEntityGQLSpy },
        { provide: GetCkModelsWithStateDtoGQL, useValue: getCkModelsWithStateGQLSpy },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: getEntitiesByCkTypeGQLSpy },
        { provide: QueryExecutorService, useValue: queryExecutorSpy },
        { provide: Apollo, useValue: apolloSpy },
        { provide: MeshBoardStateService, useValue: stateServiceSpy },
        { provide: MeshBoardVariableService, useValue: variableServiceSpy }
      ]
    });

    service = TestBed.inject(MeshBoardDataService);
    stateServiceSpy.getVariables.mockReturnValue([]);
    stateServiceSpy.resolveCurrentTimeRange.mockReturnValue(null);
    variableServiceSpy.convertToFieldFilterDto.mockReturnValue(undefined);
  });

  // ========================================================================
  // fetchData Tests
  // ========================================================================

  describe('fetchData', () => {
    it('should return null for unsupported data source types', () => new Promise<void>((done) => {
      const dataSource: PersistentQueryDataSource = {
        type: 'persistentQuery',
        queryRtId: 'test-query'
      };

      service.fetchData(dataSource).subscribe(result => {
        expect(result).toBeNull();
        done();
      });
    }));

    it('should return static data for static data source', () => new Promise<void>((done) => {
      const staticData = { rtId: 'static-1', ckTypeId: 'TestType', attributes: [], associations: [] };
      const dataSource: StaticDataSource = {
        type: 'static',
        data: staticData
      };

      service.fetchData(dataSource).subscribe(result => {
        expect(result).toEqual(staticData);
        done();
      });
    }));

    it('should call fetchRuntimeEntity for runtimeEntity data source', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      // Mock the GraphQL response
      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'test-rt-id',
                ckTypeId: 'TestType',
                rtDisplayName: 'Test Entity',
                rtWellKnownName: null,
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: { items: [] },
                associations: { definitions: { totalCount: null, pageInfo: { hasNextPage: false, endCursor: null }, items: [] } }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchData(dataSource).subscribe(result => {
        expect(getDashboardEntityGQLSpy.fetch).toHaveBeenCalled();
        expect(result).toBeDefined();
        const entity = result as RuntimeEntityData;
        expect(entity?.rtId).toBe('test-rt-id');
        done();
      });
    }));
  });

  // ========================================================================
  // fetchRuntimeEntity Tests
  // ========================================================================

  describe('fetchRuntimeEntity', () => {
    it('should return null when rtId is missing', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        ckTypeId: 'TestType'
      };

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result).toBeNull();
        expect(getDashboardEntityGQLSpy.fetch).not.toHaveBeenCalled();
        done();
      });
    }));

    it('should return null when ckTypeId is missing', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id'
      };

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result).toBeNull();
        expect(getDashboardEntityGQLSpy.fetch).not.toHaveBeenCalled();
        done();
      });
    }));

    it('should return null when entity not found', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'non-existent',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: []
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result).toBeNull();
        done();
      });
    }));

    it('should map entity data correctly', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'test-rt-id',
                ckTypeId: 'TestType',
                rtWellKnownName: 'test-name',
                rtDisplayName: 'Test Entity',
                rtCreationDateTime: '2024-01-01T00:00:00Z',
                rtChangedDateTime: '2024-01-02T00:00:00Z',
                attributes: {
                  items: [
                    { attributeName: 'attr1', value: 'value1' },
                    { attributeName: 'attr2', value: 42 }
                  ]
                },
                associations: {
                  definitions: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    totalCount: 1,
                    items: [{
                      targetRtId: 'target-1',
                      targetCkTypeId: 'TargetType',
                      originRtId: 'test-rt-id',
                      originCkTypeId: 'TestType',
                      ckAssociationRoleId: 'role-1'
                    }]
                  }
                }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result).toBeDefined();
        expect(result?.rtId).toBe('test-rt-id');
        expect(result?.ckTypeId).toBe('TestType');
        expect(result?.rtWellKnownName).toBe('test-name');
        expect(result?.attributes.length).toBe(2);
        expect(result?.attributes[0]).toEqual({ attributeName: 'attr1', value: 'value1' });
        expect(result?.associations.length).toBe(1);
        expect(result?.associations[0].targetRtId).toBe('target-1');
        done();
      });
    }));

    describe('association paging (AB#9825)', () => {
      const dataSource: RuntimeEntityDataSource = { type: 'runtimeEntity', rtId: 'ctx', ckTypeId: 'TestType' };

      /** The server's answer for `total` association definitions, served in offset pages. */
      function serveDefinitions(total: number): void {
        getDashboardEntityGQLSpy.fetch.mockImplementation(((options: { variables: Record<string, unknown> }) => {
          const v = options.variables;
          const first = v['associationsFirst'] as number;
          const after = v['associationsAfter'] as string | null | undefined;
          const start = after == null ? 0 : Number(after) + 1;
          const end = Math.min(start + first, total);
          const items = Array.from({ length: end - start }, (_, i) => ({
            targetRtId: `t-${start + i}`,
            targetCkTypeId: 'TargetType',
            originRtId: 'ctx',
            originCkTypeId: 'TestType',
            ckAssociationRoleId: 'System/RelatedTo'
          }));
          return of({
            data: {
              runtime: {
                runtimeEntities: {
                  items: [{
                    rtId: 'ctx',
                    ckTypeId: 'TestType',
                    rtWellKnownName: null,
                    rtDisplayName: 'Context',
                    rtCreationDateTime: null,
                    rtChangedDateTime: null,
                    attributes: { items: after == null ? [{ attributeName: 'name', value: 'Context' }] : [] },
                    associations: {
                      definitions: {
                        totalCount: total,
                        pageInfo: { hasNextPage: end < total, endCursor: String(end - 1) },
                        items
                      }
                    }
                  }]
                }
              }
            },
            loading: false,
            networkStatus: 7
          });
        }) as never);
      }

      function requestedVariables(): Record<string, unknown>[] {
        return getDashboardEntityGQLSpy.fetch.mock.calls.map(c => (c[0] as { variables: Record<string, unknown> }).variables);
      }

      it('reads 2500 associations in pages of at most 1000, each exactly once', async () => {
        serveDefinitions(2500);

        const entity = await firstValueFrom(service.fetchRuntimeEntity(dataSource));

        const calls = requestedVariables();
        expect(calls.length).toBe(3);
        for (const v of calls) {
          expect(v['withAssociations']).toBe(true);
          expect(v['associationsFirst']).toBeLessThanOrEqual(1000);
        }
        expect(calls.map(v => v['associationsAfter'] ?? null)).toEqual([null, '999', '1999']);
        // Follow-up pages read no attributes; the entity's attributes come from the first page.
        expect((calls[1]['attributeNames'] as string[]).length).toBe(0);
        expect(entity?.attributes).toEqual([{ attributeName: 'name', value: 'Context' }]);
        expect(entity?.associations.length).toBe(2500);
        expect(new Set(entity?.associations.map(a => a.targetRtId)).size).toBe(2500);
      });

      it('sends exactly one request for 1000 associations or fewer', async () => {
        serveDefinitions(1000);

        const entity = await firstValueFrom(service.fetchEntityWithAssociations('ctx', 'TestType'));

        expect(getDashboardEntityGQLSpy.fetch).toHaveBeenCalledTimes(1);
        expect(entity?.associations.length).toBe(1000);
      });

      it('fails the read when a follow-up page fails - no partial association list', async () => {
        serveDefinitions(2500);
        const served = getDashboardEntityGQLSpy.fetch.getMockImplementation()!;
        getDashboardEntityGQLSpy.fetch.mockImplementation(((options: { variables: Record<string, unknown> }) =>
          options.variables['associationsAfter'] == null
            ? served(options as never)
            : throwError(() => new Error('page refused'))) as never);

        await expect(firstValueFrom(service.fetchRuntimeEntity(dataSource))).rejects.toThrow('page refused');
      });
    });

    it('should handle null attributes gracefully', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'test-rt-id',
                ckTypeId: 'TestType',
                rtDisplayName: 'Test Entity',
                rtWellKnownName: null,
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: {
                  items: [
                    null,
                    { attributeName: null, value: 'skip-me' },
                    { attributeName: 'valid', value: 'keep' }
                  ]
                },
                associations: { definitions: { totalCount: null, pageInfo: { hasNextPage: false, endCursor: null }, items: [] } }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result?.attributes.length).toBe(1);
        expect(result?.attributes[0].attributeName).toBe('valid');
        done();
      });
    }));

    it('should handle null associations gracefully', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'test-rt-id',
                ckTypeId: 'TestType',
                rtDisplayName: 'Test Entity',
                rtWellKnownName: null,
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: { items: [] },
                associations: {
                  definitions: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    totalCount: null,
                    items: [
                      null,
                      {
                        targetRtId: 'valid-target',
                        targetCkTypeId: 'TargetType',
                        originRtId: 'test-rt-id',
                        originCkTypeId: 'TestType',
                        ckAssociationRoleId: 'role-1'
                      }
                    ]
                  }
                }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result?.associations.length).toBe(1);
        expect(result?.associations[0].targetRtId).toBe('valid-target');
        done();
      });
    }));
  });

  // ========================================================================
  // fetchEntityWithAssociations Tests
  // ========================================================================

  describe('fetchAssociationTargets (AB#5542)', () => {
    it('requests only the type-aware safe subset of the configured attribute names', async () => {
      const gql = TestBed.inject(GetAssociationTargetsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [] } } } }) as never);

      await firstValueFrom(service.fetchAssociationTargets('r1', 'Src/Type', 'Tgt/Type', 'Role', 'out', ['name', 'password']));

      expect(fetch.mock.lastCall![0]!.variables!.attributeNames).toEqual(['name']);
    });

    it('reads a group of 2500 targets in pages of at most 1000 (AB#9825)', async () => {
      const gql = TestBed.inject(GetAssociationTargetsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockImplementation(((options: { variables: { first: number; after?: string | null } }) => {
        const start = options.variables.after == null ? 0 : Number(options.variables.after) + 1;
        const end = Math.min(start + options.variables.first, 2500);
        return of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'r1', associations: { targets: {
          totalCount: 2500,
          pageInfo: { hasNextPage: end < 2500, endCursor: String(end - 1) },
          items: Array.from({ length: end - start }, (_, i) => ({ rtId: `t${start + i}`, ckTypeId: 'TestModel/Target', attributes: { items: [] } }))
        } } }] } } } });
      }) as never);

      const targets = await firstValueFrom(service.fetchAssociationTargets('r1', 'TestModel/Source', 'TestModel/Target', 'Role', 'out', [], 2500));

      expect(targets.length).toBe(2500);
      expect(new Set(targets.map(t => t.rtId)).size).toBe(2500);
      const variables = fetch.mock.calls.map(c => (c[0] as { variables: { first: number; after?: string | null } }).variables);
      expect(variables.map(v => v.first)).toEqual([1000, 1000, 1000]);
      expect(variables.map(v => v.after ?? null)).toEqual([null, '999', '1999']);
    });

    it('fails instead of returning a cut list when a page gives no new cursor (AB#9825)', async () => {
      const gql = TestBed.inject(GetAssociationTargetsDtoGQL);
      vi.spyOn(gql, 'fetch').mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'r1', associations: { targets: {
        totalCount: 2500, pageInfo: { hasNextPage: true, endCursor: '999' },
        items: Array.from({ length: 1000 }, (_, i) => ({ rtId: `t${i}`, ckTypeId: 'TestModel/Target', attributes: { items: [] } }))
      } } }] } } } }) as never);

      await expect(firstValueFrom(service.fetchAssociationTargets('r1', 'TestModel/Source', 'TestModel/Target', 'Role', 'out', [], 2500)))
        .rejects.toThrow('incomplete');
    });

    it('returns the wanted targets of a full page even when that page gives no cursor (AB#9825)', async () => {
      const gql = TestBed.inject(GetAssociationTargetsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'r1', associations: { targets: {
        totalCount: 5000, pageInfo: { hasNextPage: true, endCursor: null },
        items: Array.from({ length: 100 }, (_, i) => ({ rtId: `t${i}`, ckTypeId: 'TestModel/Target', attributes: { items: [] } }))
      } } }] } } } }) as never);

      const targets = await firstValueFrom(service.fetchAssociationTargets('r1', 'TestModel/Source', 'TestModel/Target', 'Role', 'out'));

      expect(targets.length).toBe(100);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('sends one request for the default 100 targets (AB#9825)', async () => {
      const gql = TestBed.inject(GetAssociationTargetsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'r1', associations: { targets: {
        totalCount: 5000, pageInfo: { hasNextPage: true, endCursor: '99' },
        items: Array.from({ length: 100 }, (_, i) => ({ rtId: `t${i}`, ckTypeId: 'TestModel/Target', attributes: { items: [] } }))
      } } }] } } } }) as never);

      const targets = await firstValueFrom(service.fetchAssociationTargets('r1', 'TestModel/Source', 'TestModel/Target', 'Role', 'out'));

      expect(targets.length).toBe(100);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect((fetch.mock.calls[0][0] as { variables: { first: number } }).variables.first).toBe(100);
    });
  });

  describe('fetchAssociationTargetRtIds (AB#7723)', () => {
    /** One batch response: targets per source rtId (totalCount = items unless given). */
    function response(perSource: Record<string, string[]>, totalCounts: Record<string, number> = {}) {
      return of({
        data: {
          runtime: {
            runtimeEntities: {
              items: Object.entries(perSource).map(([rtId, targets]) => ({
                rtId,
                associations: {
                  targets: { totalCount: totalCounts[rtId] ?? targets.length, items: targets.map(t => ({ rtId: t })) }
                }
              }))
            }
          }
        }
      }) as never;
    }

    it('sends all sources of a hop in one request and returns the targets of all of them', async () => {
      const gql = TestBed.inject(GetAssociationTargetRtIdsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockReturnValue(response({ 'sys-1': ['dev-1', 'dev-2'], 'sys-2': ['dev-2'] }));

      const rtIds = await firstValueFrom(service.fetchAssociationTargetRtIds(['sys-1', 'sys-2'], 'Test/System', 'Test/Device', 'System/ParentChild', 'in'));

      expect(rtIds).toEqual(['dev-1', 'dev-2', 'dev-2']);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.lastCall![0]!.variables).toEqual({
        rtIds: ['sys-1', 'sys-2'],
        ckTypeId: 'Test/System',
        targetCkTypeId: 'Test/Device',
        roleId: 'System/ParentChild',
        direction: GraphDirectionDto.InboundDto,
        first: 2,
        targetsFirst: ASSOCIATION_HOP_TARGETS_PER_SOURCE
      });
    });

    it('splits large hops into batches of ASSOCIATION_HOP_SOURCE_BATCH sources', async () => {
      const gql = TestBed.inject(GetAssociationTargetRtIdsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch').mockImplementation(((options: { variables: { rtIds: string[] } }) =>
        response(Object.fromEntries(options.variables.rtIds.map(id => [id, [`t-${id}`]])))) as never);
      const sources = Array.from({ length: ASSOCIATION_HOP_SOURCE_BATCH * 2 + 1 }, (_, i) => `s-${i}`);

      const rtIds = await firstValueFrom(service.fetchAssociationTargetRtIds(sources, 'Test/System', 'Test/Device', 'System/ParentChild', 'out'));

      expect(fetch).toHaveBeenCalledTimes(3);
      expect(fetch.mock.calls.map(c => (c[0]!.variables!.rtIds as string[]).length))
        .toEqual([ASSOCIATION_HOP_SOURCE_BATCH, ASSOCIATION_HOP_SOURCE_BATCH, 1]);
      expect(fetch.mock.calls[0][0]!.variables!.direction).toBe(GraphDirectionDto.OutboundDto);
      expect(rtIds).toHaveLength(sources.length);
    });

    it('sends no request for no sources', async () => {
      const gql = TestBed.inject(GetAssociationTargetRtIdsDtoGQL);
      const fetch = vi.spyOn(gql, 'fetch');

      expect(await firstValueFrom(service.fetchAssociationTargetRtIds([], 'Test/System', 'Test/Device', 'System/ParentChild', 'in'))).toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('warns when a source has more targets than were read', async () => {
      const gql = TestBed.inject(GetAssociationTargetRtIdsDtoGQL);
      vi.spyOn(gql, 'fetch').mockReturnValue(response({ 'sys-1': ['dev-1'] }, { 'sys-1': 5 }));
      const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      await firstValueFrom(service.fetchAssociationTargetRtIds(['sys-1'], 'Test/System', 'Test/Device', 'System/ParentChild', 'in'));

      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('propagates a failed request', async () => {
      const gql = TestBed.inject(GetAssociationTargetRtIdsDtoGQL);
      vi.spyOn(gql, 'fetch').mockReturnValue(throwError(() => new Error('batch failed')) as never);

      await expect(firstValueFrom(service.fetchAssociationTargetRtIds(['sys-1'], 'Test/System', 'Test/Device', 'System/ParentChild', 'in')))
        .rejects.toThrow(/^batch failed$/);
    });
  });

  describe('fetchEntityWithAssociations', () => {
    it('requests only the secret-safe attribute names of the type (AB#5542)', async () => {
      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: { runtime: { runtimeEntities: { items: [] } } }, loading: false, networkStatus: 7
      }));

      await firstValueFrom(service.fetchEntityWithAssociations('entity-1', 'EntityType'));

      expect(getDashboardEntityGQLSpy.fetch).toHaveBeenCalledWith({
        variables: expect.objectContaining({ rtId: 'entity-1', ckTypeId: 'EntityType', attributeNames: ['name', 'value', 'groupKey'] })
      });
    });

    it('should fetch entity by rtId and ckTypeId', () => new Promise<void>((done) => {
      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'entity-1',
                ckTypeId: 'EntityType',
                rtDisplayName: 'Test Entity',
                rtWellKnownName: null,
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: { items: [] },
                associations: { definitions: { totalCount: null, pageInfo: { hasNextPage: false, endCursor: null }, items: [] } }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchEntityWithAssociations('entity-1', 'EntityType').subscribe(result => {
        expect(result?.rtId).toBe('entity-1');
        expect(result?.ckTypeId).toBe('EntityType');
        done();
      });
    }));

    it('should return null when entity not found', () => new Promise<void>((done) => {
      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: null
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchEntityWithAssociations('missing', 'TestType').subscribe(result => {
        expect(result).toBeNull();
        done();
      });
    }));
  });

  // ========================================================================
  // fetchAggregations Tests
  // ========================================================================

  describe('fetchAggregations', () => {
    it('should handle empty queries array', async () => {
      const results = await service.fetchAggregations([]);
      expect(results.size).toBe(0);
    });

    it('should fetch CK counts for ConstructionKit queries', async () => {
      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' },
        { id: 'types', ckTypeId: 'ConstructionKit/CkType', aggregation: 'count' }
      ];

      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: {
            models: { totalCount: 10 },
            types: { totalCount: 25 },
            attributes: { totalCount: 100 },
            associationRoles: { totalCount: 15 },
            enums: { totalCount: 5 },
            records: { totalCount: 3 }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);

      expect(results.get('models')).toBe(10);
      expect(results.get('types')).toBe(25);
    });

    it('should handle all CK type mappings', async () => {
      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' },
        { id: 'types', ckTypeId: 'ConstructionKit/CkType', aggregation: 'count' },
        { id: 'attrs', ckTypeId: 'ConstructionKit/CkAttribute', aggregation: 'count' },
        { id: 'roles', ckTypeId: 'ConstructionKit/CkAssociationRole', aggregation: 'count' },
        { id: 'enums', ckTypeId: 'ConstructionKit/CkEnum', aggregation: 'count' },
        { id: 'records', ckTypeId: 'ConstructionKit/CkRecord', aggregation: 'count' }
      ];

      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: {
            models: { totalCount: 10 },
            types: { totalCount: 20 },
            attributes: { totalCount: 30 },
            associationRoles: { totalCount: 40 },
            enums: { totalCount: 50 },
            records: { totalCount: 60 }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);

      expect(results.get('models')).toBe(10);
      expect(results.get('types')).toBe(20);
      expect(results.get('attrs')).toBe(30);
      expect(results.get('roles')).toBe(40);
      expect(results.get('enums')).toBe(50);
      expect(results.get('records')).toBe(60);
    });

    it('should return 0 for unknown CK types', async () => {
      const queries: AggregationQuery[] = [
        { id: 'unknown', ckTypeId: 'ConstructionKit/Unknown', aggregation: 'count' }
      ];

      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: {
            models: { totalCount: 10 },
            types: { totalCount: 20 },
            attributes: { totalCount: 30 },
            associationRoles: { totalCount: 40 },
            enums: { totalCount: 50 },
            records: { totalCount: 60 }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);
      expect(results.get('unknown')).toBe(0);
    });

    it('should fetch runtime entity counts for non-CK queries', async () => {
      const queries: AggregationQuery[] = [
        { id: 'customers', ckTypeId: 'OctoSdk/Customer', aggregation: 'count' }
      ];

      getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              totalCount: 42,
              items: []
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);
      expect(results.get('customers')).toBe(42);
    });

    it('should handle mixed CK and runtime queries', async () => {
      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' },
        { id: 'customers', ckTypeId: 'OctoSdk/Customer', aggregation: 'count' }
      ];

      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: {
            models: { totalCount: 10 },
            types: { totalCount: 20 },
            attributes: { totalCount: 30 },
            associationRoles: { totalCount: 40 },
            enums: { totalCount: 50 },
            records: { totalCount: 60 }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              totalCount: 100,
              items: []
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);
      expect(results.get('models')).toBe(10);
      expect(results.get('customers')).toBe(100);
    });

    it('should handle CK query errors gracefully', async () => {
      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' }
      ];

      apolloSpy.query.mockReturnValue(throwError(() => new Error('Network error')));
      vi.spyOn(console, 'error').mockReturnValue(undefined);

      const results = await service.fetchAggregations(queries);

      expect(results.get('models')).toBe(0);
      expect(console.error).toHaveBeenCalled();
    });

    it('should handle runtime query errors gracefully', async () => {
      const queries: AggregationQuery[] = [
        { id: 'customers', ckTypeId: 'OctoSdk/Customer', aggregation: 'count' }
      ];

      getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(throwError(() => new Error('Network error')));
      vi.spyOn(console, 'error').mockReturnValue(undefined);

      const results = await service.fetchAggregations(queries);

      expect(results.get('customers')).toBe(0);
      expect(console.error).toHaveBeenCalled();
    });

    it('should apply filters to runtime entity count queries', async () => {
      const variables: MeshBoardVariable[] = [
        { name: 'status', type: 'string', source: 'static', value: 'Active' }
      ];
      stateServiceSpy.getVariables.mockReturnValue(variables);
      variableServiceSpy.convertToFieldFilterDto.mockReturnValue([
        { attributePath: 'status', comparisonValue: 'Active', operator: FieldFilterOperatorsDto.EqualsDto }
      ]);

      const queries: AggregationQuery[] = [
        {
          id: 'active-customers',
          ckTypeId: 'OctoSdk/Customer',
          aggregation: 'count',
          filters: [{ attributePath: 'status', comparisonValue: '$status', operator: 'eq' }]
        }
      ];

      getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              totalCount: 25,
              items: []
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);

      expect(variableServiceSpy.convertToFieldFilterDto).toHaveBeenCalled();
      expect(results.get('active-customers')).toBe(25);
    });

    it('should handle null totalCount', async () => {
      const queries: AggregationQuery[] = [
        { id: 'customers', ckTypeId: 'OctoSdk/Customer', aggregation: 'count' }
      ];

      getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              totalCount: null,
              items: []
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const results = await service.fetchAggregations(queries);
      expect(results.get('customers')).toBe(0);
    });
  });

  // ========================================================================
  // fetchCkQueryData Tests
  // ========================================================================

  // Helper to create a mock CK model item
  function createMockCkModel(modelState: string | null, customField?: string) {
    return {
      modelState,
      id: {
        name: 'TestModel',
        version: '1.0.0',
        fullName: 'Test/TestModel',
        semanticVersionedFullName: 'Test/TestModel@1.0.0'
      },
      ...(customField ? { customField } : {})
    };
  }

  describe('fetchCkQueryData', () => {
    it('should fetch and group models by modelState', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models',
        groupBy: 'modelState'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(of({
        data: {
          constructionKit: {
            models: {
              totalCount: 5,
              items: [
                createMockCkModel('Development'),
                createMockCkModel('Development'),
                createMockCkModel('Released'),
                createMockCkModel('Released'),
                createMockCkModel('Deprecated')
              ]
            }
          }
        },
        loading: false,
        networkStatus: 7
      } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

      const result = await service.fetchCkQueryData(dataSource);

      expect(result.totalCount).toBe(5);
      expect(result.items.length).toBe(3);

      const devItem = result.items.find(i => i.category === 'Development');
      expect(devItem?.value).toBe(2);

      const releasedItem = result.items.find(i => i.category === 'Released');
      expect(releasedItem?.value).toBe(2);

      const deprecatedItem = result.items.find(i => i.category === 'Deprecated');
      expect(deprecatedItem?.value).toBe(1);
    });

    it('should use default groupBy (modelState) when not specified', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(of({
        data: {
          constructionKit: {
            models: {
              totalCount: 2,
              items: [
                createMockCkModel('Development'),
                createMockCkModel('Released')
              ]
            }
          }
        },
        loading: false,
        networkStatus: 7
      } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

      const result = await service.fetchCkQueryData(dataSource);
      expect(result.items.length).toBe(2);
    });

    it('should handle null modelState as Unknown', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(of({
        data: {
          constructionKit: {
            models: {
              totalCount: 2,
              items: [
                createMockCkModel(null),
                createMockCkModel('Released')
              ]
            }
          }
        },
        loading: false,
        networkStatus: 7
      } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

      const result = await service.fetchCkQueryData(dataSource);

      const unknownItem = result.items.find(i => i.category === 'Unknown');
      expect(unknownItem?.value).toBe(1);
    });

    it('should handle null items in array', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(of({
        data: {
          constructionKit: {
            models: {
              totalCount: 2,
              items: [
                null,
                createMockCkModel('Released')
              ]
            }
          }
        },
        loading: false,
        networkStatus: 7
      } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

      const result = await service.fetchCkQueryData(dataSource);
      expect(result.items.length).toBe(1);
      expect(result.items[0].category).toBe('Released');
    });

    it('should return empty result for unsupported query targets', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'types' // Not yet implemented
      };

      vi.spyOn(console, 'warn').mockReturnValue(undefined);
      const result = await service.fetchCkQueryData(dataSource);

      expect(result.items).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(console.warn).toHaveBeenCalledWith('CK query target not yet implemented: types');
    });

    it('should handle query errors gracefully', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(throwError(() => new Error('Query failed')));
      vi.spyOn(console, 'error').mockReturnValue(undefined);

      const result = await service.fetchCkQueryData(dataSource);

      expect(result.items).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(console.error).toHaveBeenCalled();
    });

    it('should group by custom field', async () => {
      const dataSource: ConstructionKitQueryDataSource = {
        type: 'constructionKitQuery',
        queryTarget: 'models',
        groupBy: 'customField'
      };

      getCkModelsWithStateGQLSpy.fetch.mockReturnValue(of({
        data: {
          constructionKit: {
            models: {
              totalCount: 3,
              items: [
                createMockCkModel('Dev', 'A'),
                createMockCkModel('Dev', 'A'),
                createMockCkModel('Rel', 'B')
              ]
            }
          }
        },
        loading: false,
        networkStatus: 7
      } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

      const result = await service.fetchCkQueryData(dataSource);

      expect(result.items.length).toBe(2);
      expect(result.items.find(i => i.category === 'A')?.value).toBe(2);
      expect(result.items.find(i => i.category === 'B')?.value).toBe(1);
    });
  });

  // ========================================================================
  // fetchRepeaterData Tests (Widget Group)
  // ========================================================================

  describe('fetchRepeaterData', () => {
    describe('Query Mode', () => {
      it('should return empty array when no queryRtId or ckTypeId configured', async () => {
        vi.spyOn(console, 'warn').mockReturnValue(undefined);
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery'
        };

        const result = await service.fetchRepeaterData(dataSource);

        expect(result).toEqual([]);
        expect(console.warn).toHaveBeenCalledWith('RepeaterQueryDataSource has neither queryRtId nor ckTypeId configured');
      });

      it('should fetch data from persistent query', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123',
          maxItems: 10
        };

        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([
          {
            rtId: 'entity-1',
            ckTypeId: 'TestType',
            cells: [
              { attributePath: 'name', value: 'Machine 1' },
              { attributePath: 'value', value: 100 }
            ]
          },
          {
            rtId: 'entity-2',
            ckTypeId: 'TestType',
            cells: [
              { attributePath: 'name', value: 'Machine 2' },
              { attributePath: 'value', value: 200 }
            ]
          }
        ], 'TestType')));

        const result = await service.fetchRepeaterData(dataSource);

        expect(result.length).toBe(2);
        expect(result[0].rtId).toBe('entity-1');
        expect(result[0].ckTypeId).toBe('TestType');
        expect(result[0].attributes.get('name')).toBe('Machine 1');
        expect(result[0].attributes.get('value')).toBe(100);
        expect(result[1].rtId).toBe('entity-2');
        expect(result[1].attributes.get('name')).toBe('Machine 2');
      });

      describe('with an invalid host period (AB#7582)', () => {
        beforeEach(() => {
          stateServiceSpy.isStreamDataBlockedByHostTimeRange.mockReturnValue(true);
          queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([
            { rtId: 'entity-1', ckTypeId: 'TestType', cells: [{ attributePath: 'name', value: 'Machine 1' }] }
          ], 'TestType')));
        });

        it('sends no stream-data query and shows no items', async () => {
          const result = await service.fetchRepeaterData({ type: 'repeaterQuery', queryRtId: 'sd-1', queryFamily: 'streamData' });

          expect(queryExecutorSpy.execute).not.toHaveBeenCalled();
          expect(result).toEqual([]);
        });

        it('resolves an unknown family first and skips a stream-data query', async () => {
          queryExecutorSpy.resolveFamily.mockResolvedValue('streamData');

          const result = await service.fetchRepeaterData({ type: 'repeaterQuery', queryRtId: 'sd-1' });

          expect(queryExecutorSpy.resolveFamily).toHaveBeenCalledWith('sd-1');
          expect(queryExecutorSpy.execute).not.toHaveBeenCalled();
          expect(result).toEqual([]);
        });

        it('still runs a runtime query', async () => {
          const result = await service.fetchRepeaterData({ type: 'repeaterQuery', queryRtId: 'rt-1', queryFamily: 'runtime' });

          expect(queryExecutorSpy.execute).toHaveBeenCalledTimes(1);
          expect(result.length).toBe(1);
        });
      });

      it('should sanitize attribute paths (replace dots with underscores)', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123'
        };

        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([{
          rtId: 'entity-1',
          ckTypeId: 'TestType',
          cells: [{ attributePath: 'nested.attribute.path', value: 'test-value' }]
        }], 'TestType')));

        const result = await service.fetchRepeaterData(dataSource);

        expect(result[0].attributes.get('nested_attribute_path')).toBe('test-value');
        // Also stores original path
        expect(result[0].attributes.get('nested.attribute.path')).toBe('test-value');
      });

      it('should use default maxItems of 50 and pass undefined family for legacy configs', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123'
        };

        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([])));

        await service.fetchRepeaterData(dataSource);

        // Legacy configs don't carry queryFamily; the executor falls back to
        // a one-time rtId lookup. streamDataArgs is undefined when no time
        // filter is active.
        expect(queryExecutorSpy.execute).toHaveBeenCalledWith(undefined, 'query-123', {
          first: 50,
          streamDataArgs: undefined
        });
      });

      it('caps a persisted maxItems above the page limit at 1000 (AB#8907)', async () => {
        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([])));

        await service.fetchRepeaterData({ type: 'repeaterQuery', queryRtId: 'query-123', queryFamily: 'runtime', maxItems: 5000 });

        expect(queryExecutorSpy.execute).toHaveBeenCalledWith('runtime', 'query-123', { first: 1000, streamDataArgs: undefined });
      });

      it('should route stream-data queries with the time-range from state', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'sd-query-1',
          queryFamily: 'streamData',
          maxItems: 25
        };

        const from = new Date('2024-01-01T00:00:00Z');
        const to = new Date('2024-01-31T23:59:59Z');
        stateServiceSpy.resolveCurrentTimeRange.mockReturnValue({ from, to });
        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([])));

        await service.fetchRepeaterData(dataSource);

        expect(queryExecutorSpy.execute).toHaveBeenCalledWith('streamData', 'sd-query-1', {
          first: 25,
          streamDataArgs: { from, to }
        });
      });

      it('should return empty array when query returns no items', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123'
        };

        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([])));

        const result = await service.fetchRepeaterData(dataSource);
        expect(result).toEqual([]);
      });

      it('should handle query errors gracefully', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123'
        };

        queryExecutorSpy.execute.mockReturnValue(throwError(() => new Error('Query failed')));
        vi.spyOn(console, 'error').mockReturnValue(undefined);

        const result = await service.fetchRepeaterData(dataSource);

        expect(result).toEqual([]);
        expect(console.error).toHaveBeenCalled();
      });

      it('should generate row IDs when rtId is not available', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123'
        };

        queryExecutorSpy.execute.mockReturnValue(of({
          family: 'runtime',
          queryRtId: null,
          associatedCkTypeId: 'TestType',
          columns: [],
          rows: [
            { __typename: 'RtAggregationQueryRow', rtId: null, ckTypeId: 'TestType', cells: [{ attributePath: 'count', value: 10 }] },
            { __typename: 'RtAggregationQueryRow', rtId: null, ckTypeId: 'TestType', cells: [{ attributePath: 'count', value: 20 }] }
          ],
          totalCount: 2,
          hasNextPage: false,
          endCursor: null
        } satisfies QueryExecutionResult));

        const result = await service.fetchRepeaterData(dataSource);

        expect(result[0].rtId).toBe('row-0');
        expect(result[1].rtId).toBe('row-1');
      });
    });

    describe('Entity Mode', () => {
      it('caps a persisted maxItems above the page limit at 1000 (AB#8907)', async () => {
        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: { runtime: { runtimeEntities: { totalCount: 0, items: [] } } },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        await service.fetchRepeaterData({ type: 'repeaterQuery', ckTypeId: 'TestModel/Machine', maxItems: 2500 });

        const variables = (getEntitiesByCkTypeGQLSpy.fetch.mock.calls[0][0] as { variables: { first: number } }).variables;
        expect(variables.first).toBe(1000);
      });

      it('keeps a maxItems within the page limit unchanged', async () => {
        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: { runtime: { runtimeEntities: { totalCount: 0, items: [] } } },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        await service.fetchRepeaterData({ type: 'repeaterQuery', ckTypeId: 'TestModel/Machine', maxItems: 100 });

        const variables = (getEntitiesByCkTypeGQLSpy.fetch.mock.calls[0][0] as { variables: { first: number } }).variables;
        expect(variables.first).toBe(100);
      });

      it('should fetch entities by CK type', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          ckTypeId: 'OctoSdk/Machine',
          maxItems: 20
        };

        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: {
            runtime: {
              runtimeEntities: {
                totalCount: 2,
                items: [
                  {
                    rtId: 'machine-1',
                    ckTypeId: 'OctoSdk/Machine',
                    rtWellKnownName: 'Machine Alpha',
                    rtDisplayName: 'Test Entity',
                    attributes: {
                      items: [
                        { attributeName: 'status', value: 'Running' },
                        { attributeName: 'temperature', value: 65 }
                      ]
                    }
                  },
                  {
                    rtId: 'machine-2',
                    ckTypeId: 'OctoSdk/Machine',
                    rtWellKnownName: 'Machine Beta',
                    attributes: {
                      items: [
                        { attributeName: 'status', value: 'Stopped' },
                        { attributeName: 'temperature', value: 22 }
                      ]
                    }
                  }
                ]
              }
            }
          },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        const result = await service.fetchRepeaterData(dataSource);

        expect(result.length).toBe(2);
        expect(result[0].rtId).toBe('machine-1');
        expect(result[0].ckTypeId).toBe('OctoSdk/Machine');
        expect(result[0].rtWellKnownName).toBe('Machine Alpha');
        expect(result[0].attributes.get('status')).toBe('Running');
        expect(result[0].attributes.get('temperature')).toBe(65);
        expect(result[1].rtId).toBe('machine-2');
        expect(result[1].rtWellKnownName).toBe('Machine Beta');
      });

      it('should apply filters with variable resolution', async () => {
        const variables: MeshBoardVariable[] = [
          { name: 'statusFilter', type: 'string', source: 'static', value: 'Active' }
        ];
        stateServiceSpy.getVariables.mockReturnValue(variables);
        variableServiceSpy.convertToFieldFilterDto.mockReturnValue([
          { attributePath: 'status', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: 'Active' }
        ]);

        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          ckTypeId: 'OctoSdk/Machine',
          filters: [{ attributePath: 'status', operator: 'eq', comparisonValue: '$statusFilter' }],
          maxItems: 10
        };

        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: {
            runtime: {
              runtimeEntities: {
                totalCount: 1,
                items: [
                  {
                    rtId: 'machine-1',
                    ckTypeId: 'OctoSdk/Machine',
                    rtWellKnownName: 'Active Machine',
                    attributes: { items: [] }
                  }
                ]
              }
            }
          },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        const result = await service.fetchRepeaterData(dataSource);

        expect(variableServiceSpy.convertToFieldFilterDto).toHaveBeenCalled();
        expect(result.length).toBe(1);
        expect(result[0].rtWellKnownName).toBe('Active Machine');
      });

      it('should handle entity fetch errors gracefully', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          ckTypeId: 'OctoSdk/Machine'
        };

        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(throwError(() => new Error('Fetch failed')));
        vi.spyOn(console, 'error').mockReturnValue(undefined);

        const result = await service.fetchRepeaterData(dataSource);

        expect(result).toEqual([]);
        expect(console.error).toHaveBeenCalled();
      });

      it('should handle null entities gracefully', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          ckTypeId: 'OctoSdk/Machine'
        };

        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: {
            runtime: {
              runtimeEntities: {
                totalCount: 3,
                items: [
                  { rtId: 'machine-1', ckTypeId: 'OctoSdk/Machine', attributes: { items: [] } },
                  null,
                  { rtId: 'machine-3', ckTypeId: 'OctoSdk/Machine', attributes: { items: [] } }
                ]
              }
            }
          },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        const result = await service.fetchRepeaterData(dataSource);

        expect(result.length).toBe(2);
        expect(result[0].rtId).toBe('machine-1');
        expect(result[1].rtId).toBe('machine-3');
      });

      it('should handle null attribute items gracefully', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          ckTypeId: 'OctoSdk/Machine'
        };

        getEntitiesByCkTypeGQLSpy.fetch.mockReturnValue(of({
          data: {
            runtime: {
              runtimeEntities: {
                totalCount: 1,
                items: [
                  {
                    rtId: 'machine-1',
                    ckTypeId: 'OctoSdk/Machine',
                    attributes: {
                      items: [
                        null,
                        { attributeName: null, value: 'skip-me' },
                        { attributeName: 'validAttr', value: 'keep-me' }
                      ]
                    }
                  }
                ]
              }
            }
          },
          loading: false,
          networkStatus: 7
        } as any)); // eslint-disable-line @typescript-eslint/no-explicit-any

        const result = await service.fetchRepeaterData(dataSource);

        expect(result[0].attributes.size).toBe(1);
        expect(result[0].attributes.get('validAttr')).toBe('keep-me');
      });

      it('should prefer queryRtId over ckTypeId when both are provided', async () => {
        const dataSource: RepeaterQueryDataSource = {
          type: 'repeaterQuery',
          queryRtId: 'query-123',
          ckTypeId: 'OctoSdk/Machine'
        };

        queryExecutorSpy.execute.mockReturnValue(of(runtimeResult([])));

        await service.fetchRepeaterData(dataSource);

        expect(queryExecutorSpy.execute).toHaveBeenCalled();
        expect(getEntitiesByCkTypeGQLSpy.fetch).not.toHaveBeenCalled();
      });
    });
  });

  // ========================================================================
  // Edge Cases
  // ========================================================================

  describe('Edge Cases', () => {
    it('should handle empty runtime response', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: null
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result).toBeNull();
        done();
      });
    }));

    it('should handle undefined rtWellKnownName', () => new Promise<void>((done) => {
      const dataSource: RuntimeEntityDataSource = {
        type: 'runtimeEntity',
        rtId: 'test-rt-id',
        ckTypeId: 'TestType'
      };

      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'test-rt-id',
                ckTypeId: 'TestType',
                rtWellKnownName: null,
                rtDisplayName: 'Test Entity',
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: { items: [] },
                associations: { definitions: { totalCount: null, pageInfo: { hasNextPage: false, endCursor: null }, items: [] } }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity(dataSource).subscribe(result => {
        expect(result?.rtWellKnownName).toBeUndefined();
        done();
      });
    }));

    it('maps rtDisplayName — the label the entity selector shows for a default selection', () => new Promise<void>((done) => {
      getDashboardEntityGQLSpy.fetch.mockReturnValue(of({
        data: {
          runtime: {
            runtimeEntities: {
              items: [{
                rtId: 'fy-2026',
                ckTypeId: 'Meshmakers.Accounting/FiscalYear',
                rtWellKnownName: null,
                rtDisplayName: '2026',
                rtCreationDateTime: null,
                rtChangedDateTime: null,
                attributes: { items: [] },
                associations: { definitions: { totalCount: null, pageInfo: { hasNextPage: false, endCursor: null }, items: [] } }
              }]
            }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      service.fetchRuntimeEntity({ type: 'runtimeEntity', rtId: 'fy-2026', ckTypeId: 'Meshmakers.Accounting/FiscalYear' }).subscribe(result => {
        expect(result?.rtDisplayName).toBe('2026');
        done();
      });
    }));

    it('should handle CK query with null constructionKit data', async () => {
      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: null
        },
        loading: false,
        networkStatus: 7
      }));

      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' }
      ];

      const results = await service.fetchAggregations(queries);
      expect(results.get('models')).toBe(0);
    });

    it('should handle CK query with null totalCount values', async () => {
      apolloSpy.query.mockReturnValue(of({
        data: {
          constructionKit: {
            models: { totalCount: null },
            types: null,
            attributes: { totalCount: undefined },
            associationRoles: {},
            enums: { totalCount: 5 },
            records: { totalCount: 0 }
          }
        },
        loading: false,
        networkStatus: 7
      }));

      const queries: AggregationQuery[] = [
        { id: 'models', ckTypeId: 'ConstructionKit/CkModel', aggregation: 'count' },
        { id: 'types', ckTypeId: 'ConstructionKit/CkType', aggregation: 'count' },
        { id: 'enums', ckTypeId: 'ConstructionKit/CkEnum', aggregation: 'count' },
        { id: 'records', ckTypeId: 'ConstructionKit/CkRecord', aggregation: 'count' }
      ];

      const results = await service.fetchAggregations(queries);
      expect(results.get('models')).toBe(0);
      expect(results.get('types')).toBe(0);
      expect(results.get('enums')).toBe(5);
      expect(results.get('records')).toBe(0);
    });
  });
});
