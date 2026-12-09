import { TestBed } from '@angular/core/testing';
import { CkModelService } from '@meshmakers/octo-services';
import { MeshBoardStateService } from './meshboard-state.service';
import { MeshBoardPersistenceService, PersistedMeshBoard } from './meshboard-persistence.service';
import { MeshBoardGridService } from './meshboard-grid.service';
import { MeshBoardConfig } from '../models/meshboard.models';

/**
 * A board load that finishes late must not switch the shared, root-provided state (AB#10519):
 * an aborted load applies nothing, and of two overlapping switches only the later one applies.
 */
describe('MeshBoardStateService — stale loads (AB#10519)', () => {
  interface PendingLoad {
    rtId: string;
    resolve: () => void;
  }

  let service: MeshBoardStateService;
  let pending: PendingLoad[];
  let persistence: {
    getMeshBoards: ReturnType<typeof vi.fn>;
    getMeshBoardWithWidgets: ReturnType<typeof vi.fn>;
    toMeshBoardConfig: ReturnType<typeof vi.fn>;
  };

  const board = (rtId: string): PersistedMeshBoard => ({ rtId, name: `Board ${rtId}` }) as PersistedMeshBoard;
  const config = (rtId: string): MeshBoardConfig => ({
    id: rtId,
    name: `Board ${rtId}`,
    columns: 6,
    rowHeight: 200,
    gap: 16,
    widgets: []
  });

  /** Resolves the oldest pending load of `rtId` and lets every continuation run. */
  async function finish(rtId: string): Promise<void> {
    const index = pending.findIndex(p => p.rtId === rtId);
    expect(index).toBeGreaterThanOrEqual(0);
    const [load] = pending.splice(index, 1);
    load.resolve();
    await flush();
  }

  async function flush(): Promise<void> {
    for (let i = 0; i < 5; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  beforeEach(() => {
    pending = [];
    persistence = {
      getMeshBoards: vi.fn().mockResolvedValue([board('a'), board('b')]),
      getMeshBoardWithWidgets: vi.fn((rtId: string) => new Promise(resolve => {
        pending.push({ rtId, resolve: () => resolve({ meshBoard: board(rtId), widgets: [] }) });
      })),
      toMeshBoardConfig: vi.fn((meshBoard: PersistedMeshBoard) => config(meshBoard.rtId))
    };
    TestBed.configureTestingModule({
      providers: [
        MeshBoardStateService,
        { provide: MeshBoardPersistenceService, useValue: persistence },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn().mockResolvedValue(true) } }
      ]
    });
    service = TestBed.inject(MeshBoardStateService);
  });

  it('applies the later switch when the earlier one finishes last', async () => {
    const first = service.switchToMeshBoard('a');
    const second = service.switchToMeshBoard('b');

    await finish('b');
    expect(service.persistedMeshBoardId()).toBe('b');
    expect(service.isLoading()).toBe(false);

    await finish('a');

    await Promise.all([first, second]);
    expect(service.persistedMeshBoardId()).toBe('b');
    expect(service.meshBoardConfig().name).toBe('Board b');
  });

  it('keeps isLoading while the later switch still runs', async () => {
    void service.switchToMeshBoard('a');
    void service.switchToMeshBoard('b');

    await finish('a');

    expect(service.isLoading()).toBe(true);
    expect(service.persistedMeshBoardId()).toBeNull();

    await finish('b');

    expect(service.isLoading()).toBe(false);
    expect(service.persistedMeshBoardId()).toBe('b');
  });

  it('an aborted switch applies nothing, also without a newer switch', async () => {
    const abort = new AbortController();
    const load = service.switchToMeshBoard('a', { signal: abort.signal });

    abort.abort();
    await finish('a');

    expect(await load).toEqual([]);
    expect(service.persistedMeshBoardId()).toBeNull();
    expect(service.loadedTenantId()).toBeNull();
    expect(service.isLoading()).toBe(false);
  });

  it('an initial load aborted while the board list loads neither lists nor switches', async () => {
    let listBoards: (boards: PersistedMeshBoard[]) => void = () => undefined;
    persistence.getMeshBoards.mockReturnValue(new Promise(resolve => (listBoards = resolve)));
    const abort = new AbortController();
    const load = service.loadInitialMeshBoard({ signal: abort.signal });
    await flush();

    abort.abort();
    listBoards([board('a')]);

    expect(await load).toEqual([]);
    expect(service.availableMeshBoards()).toEqual([]);
    expect(persistence.getMeshBoardWithWidgets).not.toHaveBeenCalled();
  });

  it('a well-known switch aborted during its initial load does not switch', async () => {
    const abort = new AbortController();
    const load = service.switchToMeshBoardByWellKnownName('cockpit', { signal: abort.signal });
    await flush();

    abort.abort();
    await finish('a');

    expect(await load).toEqual([]);
    expect(service.persistedMeshBoardId()).toBeNull();
  });

  it('a switch without options still applies its board', async () => {
    const load = service.switchToMeshBoard('a');

    await finish('a');

    await load;
    expect(service.persistedMeshBoardId()).toBe('a');
  });

  it('an initial load in a tenant without boards does not clear a switch that started meanwhile', async () => {
    let listBoards: (boards: PersistedMeshBoard[]) => void = () => undefined;
    persistence.getMeshBoards.mockReturnValue(new Promise(resolve => (listBoards = resolve)));
    const initial = service.loadInitialMeshBoard();
    await flush();

    const switched = service.switchToMeshBoard('a');
    await finish('a');
    listBoards([]);
    await Promise.all([initial, switched]);

    expect(service.persistedMeshBoardId()).toBe('a');
  });

  it('of two initial loads without a signal the earlier one finishing last writes no board list', async () => {
    const lists: ((boards: PersistedMeshBoard[]) => void)[] = [];
    persistence.getMeshBoards.mockImplementation(() => new Promise(resolve => lists.push(resolve)));
    const earlier = service.loadInitialMeshBoard();
    await flush();
    const later = service.loadInitialMeshBoard();
    await flush();
    expect(lists.length).toBe(2);

    lists[1]([board('b')]);
    await flush();
    await finish('b');
    lists[0]([board('a'), board('old')]);
    await Promise.all([earlier, later]);

    expect(service.availableMeshBoards().map(b => b.rtId)).toEqual(['b']);
    expect(service.persistedMeshBoardId()).toBe('b');
    expect(pending).toEqual([]);
    expect(service.isLoading()).toBe(false);
  });

  it('an overtaken initial load answers only once the newer load wrote the board list', async () => {
    const lists: ((boards: PersistedMeshBoard[]) => void)[] = [];
    persistence.getMeshBoards.mockImplementation(() => new Promise(resolve => lists.push(resolve)));
    let earlierDone = false;
    const earlier = service.loadInitialMeshBoard().then(result => {
      earlierDone = true;
      return result;
    });
    await flush();
    const later = service.loadInitialMeshBoard();
    await flush();

    lists[0]([board('a')]); // the overtaken load gets its list first
    await flush();
    expect(earlierDone).toBe(false);

    lists[1]([board('b')]);
    await flush();
    await finish('b');
    await Promise.all([earlier, later]);

    expect(earlierDone).toBe(true);
    expect(service.availableMeshBoards().map(b => b.rtId)).toEqual(['b']);
    expect(persistence.getMeshBoardWithWidgets).toHaveBeenCalledTimes(1);
  });

  it('a newer initial load that finds no boards outlives the board switch of an older load', async () => {
    const lists: ((boards: PersistedMeshBoard[]) => void)[] = [];
    persistence.getMeshBoards.mockImplementation(() => new Promise(resolve => lists.push(resolve)));
    const older = service.loadInitialMeshBoard();
    await flush();
    lists[0]([board('a')]);
    await flush();
    expect(pending.map(p => p.rtId)).toEqual(['a']); // the older load's switch runs

    const newer = service.loadInitialMeshBoard();
    await flush();
    lists[1]([]);
    await flush();
    await finish('a');
    await Promise.all([older, newer]);

    expect(service.persistedMeshBoardId()).toBeNull();
    expect(service.availableMeshBoards()).toEqual([]);
  });

  it('a stale or aborted switch whose load fails or finds no board changes no state', async () => {
    void service.switchToMeshBoard('a');
    await finish('a');
    const configBefore = service.meshBoardConfig();

    persistence.getMeshBoardWithWidgets.mockRejectedValueOnce(new Error('network'));
    const abort = new AbortController();
    const failed = service.switchToMeshBoard('b', { signal: abort.signal });
    abort.abort();
    await failed;

    persistence.getMeshBoardWithWidgets.mockResolvedValueOnce(null);
    await service.switchToMeshBoard('missing');

    expect(service.persistedMeshBoardId()).toBe('a');
    expect(service.meshBoardConfig()).toBe(configBefore);
    expect(service.isLoading()).toBe(false);
  });
});
