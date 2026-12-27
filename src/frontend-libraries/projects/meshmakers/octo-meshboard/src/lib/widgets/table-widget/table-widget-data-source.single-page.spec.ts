import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { CkModelService } from '@meshmakers/octo-services';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { FetchDataOptions, FetchResultTyped, ListViewComponent } from '@meshmakers/shared-ui';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { QueryExecutionResult, QueryExecutorService, QueryResultRow } from '../../services/query-executor.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { TableWidgetDataSourceDirective, isSinglePageResult } from './table-widget-data-source.directive';
import { PersistentQueryDataSource, TableWidgetConfig } from '../../models/meshboard.models';

/**
 * AB#11810: the table widget hides its pager when every row fits on the first page, so a small tile
 * keeps its height for rows. The data source reports that after each fetch.
 */
describe('isSinglePageResult (AB#11810)', () => {
  const options = (skip: number | undefined, take: number | undefined): FetchDataOptions =>
    ({ state: { skip, take } }) as FetchDataOptions;
  const resultOf = (total: number) => new FetchResultTyped<unknown>([], total);

  it('is true on the first page when the total is at most the page size', () => {
    expect(isSinglePageResult(resultOf(1), options(0, 1))).toBe(true);
    expect(isSinglePageResult(resultOf(3), options(0, 10))).toBe(true);
    expect(isSinglePageResult(resultOf(0), options(undefined, 10))).toBe(true);
  });

  it('is false when there are more rows than one page holds', () => {
    expect(isSinglePageResult(resultOf(11), options(0, 10))).toBe(false);
  });

  it('is false on a later page, so the user can page back after the result shrank', () => {
    expect(isSinglePageResult(resultOf(3), options(10, 10))).toBe(false);
  });

  it('is false without a result or without a page size', () => {
    expect(isSinglePageResult(null, options(0, 10))).toBe(false);
    expect(isSinglePageResult(resultOf(1), options(0, undefined))).toBe(false);
    expect(isSinglePageResult(resultOf(0), options(0, 0))).toBe(false);
  });
});

describe('TableWidgetDataSourceDirective — fitsOnOnePage (AB#11810)', () => {
  let queryExecutor: { execute: ReturnType<typeof vi.fn> };

  const QUERY: PersistentQueryDataSource = { type: 'persistentQuery', queryRtId: 'q-1', queryFamily: 'runtime' };

  function result(totalCount: number): QueryExecutionResult {
    const rows: QueryResultRow[] = [{ __typename: 'RtSimpleQueryRow', rtId: 'e-1', cells: [{ attributePath: 'value', value: 1 }] }];
    return {
      family: 'runtime', queryRtId: 'q-1', associatedCkTypeId: null,
      columns: [{ attributePath: 'value' }], rows, totalCount, hasNextPage: totalCount > 1, endCursor: null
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

  function createDirective(): TableWidgetDataSourceDirective {
    const directive = TestBed.runInInjectionContext(() => new TableWidgetDataSourceDirective());
    directive.config = {
      id: 'table', type: 'table', title: 'Table', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: QUERY, pageSize: 1, columns: [{ field: 'value', title: 'Value' }]
    } as TableWidgetConfig;
    return directive;
  }

  const firstPage = { state: { take: 1, skip: 0 } } as FetchDataOptions;

  it('is false before the first fetch', () => {
    expect(createDirective().fitsOnOnePage()).toBe(false);
  });

  it('turns true when the fetched page holds every row, and false again when the result grows', async () => {
    const directive = createDirective();

    queryExecutor.execute.mockReturnValue(of(result(1)));
    await firstValueFrom(directive.fetchData(firstPage));
    expect(directive.fitsOnOnePage()).toBe(true);

    queryExecutor.execute.mockReturnValue(of(result(2)));
    await firstValueFrom(directive.fetchData(firstPage));
    expect(directive.fitsOnOnePage()).toBe(false);
  });

  it('treats a failed fetch, which ends in an empty list, as one page', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const directive = createDirective();
    queryExecutor.execute.mockReturnValue(of(result(2)));
    await firstValueFrom(directive.fetchData(firstPage));
    expect(directive.fitsOnOnePage()).toBe(false);

    queryExecutor.execute.mockReturnValue(throwError(() => new Error('network')));
    await firstValueFrom(directive.fetchData(firstPage));

    expect(directive.fitsOnOnePage()).toBe(true);
    consoleError.mockRestore();
  });

  it('keeps the pager on a later page even when that page holds every remaining row', async () => {
    const directive = createDirective();
    queryExecutor.execute.mockReturnValue(of(result(2)));

    await firstValueFrom(directive.fetchData({ state: { take: 1, skip: 1 } } as FetchDataOptions));

    expect(directive.fitsOnOnePage()).toBe(false);
  });
});
