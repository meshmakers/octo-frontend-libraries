import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { GetProcessDiagramDtoGQL, GetProcessDiagramsDtoGQL, CreateProcessDiagramDtoGQL, UpdateProcessDiagramDtoGQL } from '@meshmakers/octo-process-diagrams';
import { PROCESS_DIAGRAM_LIST_PAGE_SIZE, ProcessDataService, processDiagramListVariables } from './process-data.service';
import { QueryExecutorService } from '../../../services/query-executor.service';
import { MeshBoardStateService } from '../../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../../services/meshboard-variable.service';
import { MeshBoardDataService } from '../../../services/meshboard-data.service';

/** The process diagram picker reads one bounded page and searches on the server. */
describe('ProcessDataService - diagram list', () => {
  let service: ProcessDataService;
  let fetch: ReturnType<typeof vi.fn>;

  const diagramItem = {
    rtId: 'd1', ckTypeId: 'System.UI/ProcessDiagram', name: 'Energy flow', description: null, version: '1',
    canvasWidth: 400, canvasHeight: 200, rtCreationDateTime: null, rtChangedDateTime: null
  };

  beforeEach(() => {
    fetch = vi.fn(() => of({ data: { runtime: { systemUIProcessDiagram: { totalCount: 1, items: [diagramItem] } } } }));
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
    expect(list.map(d => d.name)).toEqual(['Energy flow']);
    expect(PROCESS_DIAGRAM_LIST_PAGE_SIZE).toBeLessThanOrEqual(1000);
  });

  it('sends the typed text as a server-side search filter', async () => {
    await service.loadDiagramList('  Energy ');

    expect(fetch).toHaveBeenCalledWith({ variables: { first: 100, searchFilter: { searchTerm: 'Energy' } } });
  });

  it('returns an empty list when the load fails, so the picker shows its empty state', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetch.mockReturnValue(throwError(() => new Error('ASSET1007')));

    await expect(service.loadDiagramList()).resolves.toEqual([]);
  });

  it('builds the variables without a filter for blank text', () => {
    expect(processDiagramListVariables('   ')).toEqual({ first: 100, searchFilter: undefined });
  });
});
