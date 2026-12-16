import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { GetProcessDiagramDtoGQL, GetProcessDiagramsDtoGQL, CreateProcessDiagramDtoGQL, UpdateProcessDiagramDtoGQL } from '@meshmakers/octo-process-diagrams';
import type { GetProcessDiagramsQueryVariablesDto } from '@meshmakers/octo-process-diagrams';
import { SearchFilterTypesDto } from '@meshmakers/octo-services';
import { PROCESS_DIAGRAM_LIST_PAGE_SIZE, ProcessDataService, processDiagramListVariables } from './process-data.service';
import { QueryExecutorService } from '../../../services/query-executor.service';
import { MeshBoardStateService } from '../../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../../services/meshboard-variable.service';
import { MeshBoardDataService } from '../../../services/meshboard-data.service';

/** The process diagram picker reads one bounded page and searches on the server. */
describe('ProcessDataService - diagram list', () => {
  let service: ProcessDataService;
  let fetch: ReturnType<typeof vi.fn>;

  const names = Array.from({ length: 120 }, (_, i) => `Diagram ${String(i + 1).padStart(3, '0')}`);

  /**
   * Answers like the asset repository for a tenant with 120 diagrams: an attribute filter on `name` is
   * "contains, case-insensitive"; a search without that type is a full-text search, which does not filter here.
   */
  function serve(variables: GetProcessDiagramsQueryVariablesDto) {
    const filter = variables.searchFilter;
    const found = filter?.type === SearchFilterTypesDto.AttributeFilterDto && [filter.attributePaths].flat().includes('name')
      ? names.filter(n => n.toLowerCase().includes(filter.searchTerm.toLowerCase()))
      : names;
    const items = found.slice(0, variables.first ?? undefined).map(name => ({
      rtId: name, ckTypeId: 'System.UI/ProcessDiagram', name, description: null, version: '1',
      canvasWidth: 400, canvasHeight: 200, rtCreationDateTime: null, rtChangedDateTime: null
    }));
    return { data: { runtime: { systemUIProcessDiagram: { totalCount: found.length, items } } } };
  }

  beforeEach(() => {
    fetch = vi.fn((options: { variables: GetProcessDiagramsQueryVariablesDto }) => of(serve(options.variables)));
    TestBed.configureTestingModule({
      providers: [
        ProcessDataService,
        { provide: QueryExecutorService, useValue: {} },
        { provide: MeshBoardStateService, useValue: {} },
        { provide: MeshBoardVariableService, useValue: {} },
        { provide: MeshBoardDataService, useValue: {} },
        { provide: GetProcessDiagramDtoGQL, useValue: {} },
        { provide: GetProcessDiagramsDtoGQL, useValue: { fetch } },
        { provide: CreateProcessDiagramDtoGQL, useValue: {} },
        { provide: UpdateProcessDiagramDtoGQL, useValue: {} }
      ]
    });
    service = TestBed.inject(ProcessDataService);
  });

  it('sends first inside variables and no search filter without text', async () => {
    const list = await service.loadDiagramList();

    expect(fetch).toHaveBeenCalledWith({ variables: { first: 100, searchFilter: undefined } });
    expect(list.map(d => d.name)).toEqual(names.slice(0, 100));
    expect(PROCESS_DIAGRAM_LIST_PAGE_SIZE).toBeLessThanOrEqual(1000);
  });

  it('finds a diagram beyond the first page by a server-side name filter', async () => {
    const list = await service.loadDiagramList('  diagram 117 ');

    expect(fetch).toHaveBeenCalledWith({
      variables: {
        first: 100,
        searchFilter: { type: SearchFilterTypesDto.AttributeFilterDto, attributePaths: ['name'], searchTerm: 'diagram 117' }
      }
    });
    expect(list.map(d => d.name)).toEqual(['Diagram 117']);
  });

  it('returns no diagram when no name contains the text', async () => {
    expect(await service.loadDiagramList('zzzz')).toEqual([]);
  });

  it('rejects when the load fails, so the picker can tell an error from an empty list', async () => {
    fetch.mockReturnValue(throwError(() => new Error('ASSET1007')));

    await expect(service.loadDiagramList()).rejects.toThrow('ASSET1007');
  });

  it('builds the variables without a filter for blank text', () => {
    expect(processDiagramListVariables('   ')).toEqual({ first: 100, searchFilter: undefined });
  });
});
