import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { DialogService, WindowService } from '@progress/kendo-angular-dialog';
import { CkModelService } from '@meshmakers/octo-services';
import { WindowStateService } from '@meshmakers/shared-ui';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MeshBoardViewComponent } from './meshboard-view.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService, PersistedMeshBoard } from '../../services/meshboard-persistence.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { EditModeStateService } from '../../services/edit-mode-state.service';
import { WidgetFactoryService } from '../../services/widget-factory.service';
import { WidgetRegistryService } from '../../services/widget-registry.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { MeshBoardConfig } from '../../models/meshboard.models';

/**
 * A host that switches boards destroys the view of board A and creates one for board B (Studio home
 * tab, AB#10516). When A's load finishes after B's, the destroyed view must not switch the
 * root-provided state back to A (AB#10519).
 */
describe('MeshBoardViewComponent — a destroyed view does not switch the shared board (AB#10519)', () => {
  interface PendingLoad {
    rtId: string;
    resolve: () => void;
  }

  let pending: PendingLoad[];
  let state: MeshBoardStateService;
  let navigateByUrl: ReturnType<typeof vi.fn>;
  const route = {
    snapshot: {
      data: { meshBoardReadonly: true, meshBoardSyncUrl: true } as Record<string, unknown>,
      paramMap: convertToParamMap({}),
      queryParamMap: convertToParamMap({})
    },
    parent: null,
    root: { firstChild: null }
  };

  const board = (rtId: string): PersistedMeshBoard => ({ rtId, name: `Board ${rtId}` }) as PersistedMeshBoard;
  const config = (rtId: string): MeshBoardConfig => ({
    id: rtId,
    name: `Board ${rtId}`,
    columns: 6,
    rowHeight: 120,
    gap: 16,
    widgets: []
  });

  async function flush(): Promise<void> {
    for (let i = 0; i < 8; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  /** Resolves the oldest pending board load of `rtId` and lets every continuation run. */
  async function finish(rtId: string): Promise<void> {
    const index = pending.findIndex(p => p.rtId === rtId);
    expect(index).toBeGreaterThanOrEqual(0);
    const [load] = pending.splice(index, 1);
    load.resolve();
    await flush();
  }

  function createView(rtId: string) {
    return createViewFor({ rtId }, {});
  }

  /** A view on a route with these parameters and data (rtId, well-known name or neither). */
  function createViewFor(params: Record<string, string>, data: Record<string, unknown>) {
    route.snapshot.paramMap = convertToParamMap(params);
    route.snapshot.data = { meshBoardReadonly: true, meshBoardSyncUrl: true, ...data };
    const fixture = TestBed.createComponent(MeshBoardViewComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    pending = [];
    route.snapshot.data = { meshBoardReadonly: true, meshBoardSyncUrl: true };
    const persistence = {
      getMeshBoards: vi.fn().mockResolvedValue([board('x'), board('a'), board('b')]),
      getMeshBoardWithWidgets: vi.fn((rtId: string) => new Promise(resolve => {
        pending.push({ rtId, resolve: () => resolve({ meshBoard: board(rtId), widgets: [] }) });
      })),
      toMeshBoardConfig: vi.fn((meshBoard: PersistedMeshBoard) => config(meshBoard.rtId))
    };
    TestBed.configureTestingModule({
      imports: [MeshBoardViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MeshBoardStateService,
        EditModeStateService,
        { provide: ActivatedRoute, useValue: route },
        { provide: MeshBoardPersistenceService, useValue: persistence },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn().mockResolvedValue(true) } },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: MeshBoardVariableService, useValue: {} },
        { provide: WidgetFactoryService, useValue: {} },
        { provide: WidgetRegistryService, useValue: { getWidgetComponent: () => null } },
        {
          provide: MeshBoardDataService,
          useValue: { fetchRuntimeEntity: vi.fn().mockReturnValue(of(null)), fetchAssociationTargets: vi.fn().mockReturnValue(of([])) }
        },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: { fetch: vi.fn().mockReturnValue(of({ data: null })) } },
        { provide: DialogService, useValue: {} },
        { provide: WindowService, useValue: {} },
        { provide: WindowStateService, useValue: {} }
      ]
    });
    state = TestBed.inject(MeshBoardStateService);
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
  });

  it('keeps board B when the destroyed view of board A finishes its load last', async () => {
    const viewA = createView('a');
    await flush();
    await finish('x'); // A's initial load: the first board of the list
    expect(pending.map(p => p.rtId)).toEqual(['a']); // A's switch to its own board still runs

    viewA.destroy();
    const viewB = createView('b');
    await flush();
    await finish('x'); // B's initial load
    await finish('b'); // B's switch to its own board
    expect(state.persistedMeshBoardId()).toBe('b');

    await finish('a'); // A's switch, finished after B's

    expect(state.persistedMeshBoardId()).toBe('b');
    expect(state.meshBoardConfig().name).toBe('Board b');
    expect(navigateByUrl.mock.calls.some(([url]) => String(url).includes('/a'))).toBe(false);
    viewB.destroy();
  });

  it('a view destroyed while the board list loads never switches the board', async () => {
    const viewA = createView('a');
    viewA.destroy();
    await flush();

    expect(pending).toEqual([]);
    expect(state.persistedMeshBoardId()).toBeNull();
  });

  it('a view on a well-known route destroyed while its board loads switches nothing', async () => {
    const view = createViewFor({}, { meshBoardWellKnownName: 'cockpit' });
    await flush();
    expect(pending.map(p => p.rtId)).toEqual(['x']); // its initial load of the first board runs

    view.destroy();
    await finish('x');

    expect(state.persistedMeshBoardId()).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('a view on the default route destroyed while its board loads switches nothing', async () => {
    const view = createViewFor({}, {});
    await flush();
    expect(pending.map(p => p.rtId)).toEqual(['x']);

    view.destroy();
    await finish('x');

    expect(state.persistedMeshBoardId()).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
