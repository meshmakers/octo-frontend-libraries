import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { CkModelService } from '@meshmakers/octo-services';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { FetchDataOptions, FetchResultTyped, ListViewComponent } from '@meshmakers/shared-ui';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { QueryExecutionResult, QueryExecutorService, QueryResultRow } from '../../services/query-executor.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { TableWidgetDataSourceDirective } from './table-widget-data-source.directive';
import { PersistentQueryDataSource, TableWidgetConfig } from '../../models/meshboard.models';

/**
 * AB#11807: stream-data rows carry `timestamp` and `rtId` as row properties, not as cells. The table
 * record gets them under these names, so a column `{ field: 'timestamp' }` is no longer empty.
 * Neutral fixtures only (archive value `value`, entity `dev-1`).
 */
describe('TableWidgetDataSourceDirective — stream-data row fields (AB#11807)', () => {
  let queryExecutor: { execute: ReturnType<typeof vi.fn> };

  const QUERY: PersistentQueryDataSource = { type: 'persistentQuery', queryRtId: 'q-1', queryFamily: 'streamData' };
  const page: FetchDataOptions = { state: { take: 1, skip: 0 } } as FetchDataOptions;

  function result(rows: QueryResultRow[], columns = [{ attributePath: 'value' }]): QueryExecutionResult {
    return {
      family: 'streamData', queryRtId: 'q-1', associatedCkTypeId: null,
      columns, rows, totalCount: rows.length, hasNextPage: false, endCursor: null
    };
  }

  beforeEach(() => {
    queryExecutor = { execute: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        MeshBoardStateService,
        { provide: MeshBoardPersistenceService, useValue: {} },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn() } },
        { provide: QueryExecutorService, useValue: queryExecutor },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: { fetch: vi.fn() } },
        { provide: SecretSafeAttributeNamesService, useValue: { forCkType: vi.fn().mockResolvedValue([]) } },
        { provide: ListViewComponent, useValue: {} }
      ]
    });
  });

  async function records(executionResult: QueryExecutionResult): Promise<(Record<string, unknown> | null)[]> {
    queryExecutor.execute.mockReturnValue(of(executionResult));
    const directive = TestBed.runInInjectionContext(() => new TableWidgetDataSourceDirective());
    directive.config = {
      id: 'table', type: 'table', title: 'Table', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: QUERY, pageSize: 1,
      columns: [{ field: 'timestamp', title: 'Time' }, { field: 'value', title: 'Value' }]
    } as TableWidgetConfig;
    const fetched = await firstValueFrom(directive.fetchData(page)) as FetchResultTyped<Record<string, unknown>>;
    return fetched.data;
  }

  it('fills `timestamp` and `rtId` of a stream-data row that has no such cells', async () => {
    const data = await records(result([{
      __typename: 'StreamDataQueryRow', rtId: 'dev-1', timestamp: '2026-12-27T10:15:00Z' as unknown as Date,
      cells: [{ attributePath: 'value', value: 42 }]
    }]));

    expect(data).toEqual([{ timestamp: '2026-12-27T10:15:00Z', rtId: 'dev-1', value: 42 }]);
  });

  it('stores a Date time stamp as an ISO-8601 string, which the date-time formatter renders', async () => {
    const data = await records(result([{
      __typename: 'StreamDataQueryRow', rtId: 'dev-1', timestamp: new Date('2026-12-27T10:15:00Z'),
      cells: [{ attributePath: 'value', value: 1 }]
    }]));

    expect(data[0]?.['timestamp']).toBe('2026-12-27T10:15:00.000Z');
  });

  it('keeps a query column named `timestamp` instead of the row field', async () => {
    const data = await records(result([{
      __typename: 'StreamDataQueryRow', rtId: 'dev-1', timestamp: '2026-12-27T10:15:00Z' as unknown as Date,
      cells: [{ attributePath: 'timestamp', value: 'from-cell' }, { attributePath: 'value', value: 1 }]
    }], [{ attributePath: 'timestamp' }, { attributePath: 'value' }]));

    expect(data[0]?.['timestamp']).toBe('from-cell');
  });

  it('leaves the fields out when the row has none (aggregation without bins)', async () => {
    const data = await records(result([{
      __typename: 'StreamDataQueryRow', rtId: null, timestamp: null,
      cells: [{ attributePath: 'value', value: 3 }]
    }]));

    expect(data).toEqual([{ value: 3 }]);
  });

  it('does not add row fields to runtime query rows', async () => {
    const data = await records({
      ...result([{ __typename: 'RtSimpleQueryRow', rtId: 'e-1', cells: [{ attributePath: 'value', value: 5 }] }]),
      family: 'runtime'
    });

    expect(data).toEqual([{ value: 5 }]);
  });
});
