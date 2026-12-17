import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DialogService, WindowService } from '@progress/kendo-angular-dialog';
import { CkModelService } from '@meshmakers/octo-services';
import { WindowStateService } from '@meshmakers/shared-ui';
import { Observable, Subject, of } from 'rxjs';
import { MeshBoardViewComponent } from './meshboard-view.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { EditModeStateService } from '../../services/edit-mode-state.service';
import { WidgetFactoryService } from '../../services/widget-factory.service';
import { WidgetRegistryService } from '../../services/widget-registry.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { EntitySelectorConfig, MeshBoardConfig, RuntimeEntityData, RuntimeEntityDataSource } from '../../models/meshboard.models';

/**
 * Deleting an entity selector in the board settings (AB#11112): everything its pick had set is gone when the
 * settings are saved, as if the pick had been cleared first, and the widgets reload once without it.
 * Neutral fixtures only.
 */
describe('MeshBoardViewComponent — entity selectors changed in the settings (AB#11112)', () => {
  const SITE: EntitySelectorConfig = {
    id: 'site',
    label: 'Site',
    ckTypeId: 'Test/Site',
    attributeMappings: [{ attributePath: 'name', variableName: 'siteName' }],
    showInToolbar: true
  };
  const YEAR: EntitySelectorConfig = {
    id: 'year',
    label: 'Year',
    ckTypeId: 'Test/Year',
    attributeMappings: [{ attributePath: 'name', variableName: 'yearName' }],
    showInToolbar: true
  };
  const FOLLOWER: EntitySelectorConfig = {
    id: 'grid',
    label: 'Grid',
    ckTypeId: 'Test/Site',
    attributeMappings: [{ attributePath: 'name', variableName: 'gridName' }],
    showInToolbar: false,
    followsSelectorId: 'site'
  };
  const DEPENDENT: EntitySelectorConfig = {
    id: 'room',
    label: 'Room',
    ckTypeId: 'Test/Room',
    attributeMappings: [],
    showInToolbar: true,
    scopeSource: {
      selectorId: 'site',
      path: [{ roleId: 'System/ParentChild', direction: 'in', targetCkTypeId: 'Test/Room' }]
    }
  };

  function entity(rtId: string, ckTypeId: string): RuntimeEntityData {
    return {
      rtId,
      ckTypeId,
      rtDisplayName: `Display ${rtId}`,
      attributes: [{ attributeName: 'name', value: `Name of ${rtId}` }],
      associations: []
    } as unknown as RuntimeEntityData;
  }

  let state: MeshBoardStateService;
  let fetchRuntimeEntity: ReturnType<typeof vi.fn>;
  /** The result the settings window closes with; read when the window opens. */
  let settingsResult: () => unknown;

  function setup(selectors: EntitySelectorConfig[]) {
    const config: MeshBoardConfig = {
      id: 'board-1',
      name: 'Site board',
      columns: 6,
      rowHeight: 120,
      gap: 16,
      widgets: [],
      variables: [{ name: 'limit', type: 'number', source: 'static', value: '5' }],
      entitySelectors: selectors
    };
    fetchRuntimeEntity = vi.fn((ds: RuntimeEntityDataSource) => of(entity(ds.rtId!, ds.ckTypeId!)));
    const route = {
      snapshot: {
        data: { meshBoardWellKnownName: 'site-board' },
        paramMap: convertToParamMap({}),
        queryParamMap: convertToParamMap({})
      },
      parent: null,
      root: { firstChild: null }
    };
    TestBed.configureTestingModule({
      imports: [MeshBoardViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        MeshBoardStateService,
        { provide: ActivatedRoute, useValue: route },
        {
          provide: MeshBoardPersistenceService,
          useValue: {
            getMeshBoards: vi.fn().mockResolvedValue([{ rtId: 'board-1', name: 'Site board', rtWellKnownName: 'site-board' }]),
            getMeshBoardWithWidgets: vi.fn().mockResolvedValue({ meshBoard: { rtId: 'board-1', name: 'Site board' }, widgets: [] }),
            toMeshBoardConfig: vi.fn().mockReturnValue(config)
          }
        },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn().mockResolvedValue(true) } },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: MeshBoardVariableService, useValue: { mapAttributeTypeToVariableType: () => 'string' } },
        {
          provide: EditModeStateService,
          useValue: {
            isEditMode: () => false, isSaving: () => false, reset: vi.fn(), hasUnsavedChanges: () => false, enterEditMode: vi.fn()
          }
        },
        { provide: WidgetFactoryService, useValue: {} },
        { provide: WidgetRegistryService, useValue: { getWidgetComponent: () => null } },
        {
          provide: MeshBoardDataService,
          useValue: {
            fetchRuntimeEntity,
            fetchAssociationTargets: vi.fn(() => of([])),
            fetchAssociationTargetRtIds: vi.fn(() => of(['room-1', 'room-2']))
          }
        },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: { fetch: () => of({ data: null }) } },
        { provide: DialogService, useValue: {} },
        { provide: WindowService, useValue: {} },
        {
          provide: WindowStateService,
          useValue: {
            resolveWindowSize: (_key: string, size: unknown) => size,
            getDimensions: () => null,
            saveDimensions: vi.fn(),
            applyModalBehavior: vi.fn()
          }
        }
      ]
    });
    state = TestBed.inject(MeshBoardStateService);
    const fixture = TestBed.createComponent(MeshBoardViewComponent);
    // The component imports Kendo's window module, so its WindowService is not the one provided above.
    (fixture.componentInstance as unknown as { windowService: unknown }).windowService = {
      open: () => ({ window: {}, content: {}, result: of(settingsResult()) })
    };
    return fixture;
  }

  type Fixture = ReturnType<typeof setup>;

  async function settle(fixture: Fixture): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function pick(fixture: Fixture, selectorId: string, rtId: string): Promise<void> {
    return fixture.componentInstance.onEntitySelectorSelected(
      { selectorId, entity: { rtId, displayName: `Display ${rtId}` } } as never
    );
  }

  /** Saves the settings as the dialog does: its copy of the settings, without the selectors `ids`. */
  function saveWithout(fixture: Fixture, ...ids: string[]): Promise<void> {
    settingsResult = () => {
      const current = state.getCurrentSettings();
      return { ...current, entitySelectors: (current.entitySelectors ?? []).filter(s => !ids.includes(s.id)) };
    };
    return fixture.componentInstance.openSettings();
  }

  const variableNames = (): string[] => state.getVariables().map(v => v.name).sort();

  it('drops what the last selector had set and reloads the widgets once without it', async () => {
    const fixture = setup([SITE]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    expect(variableNames()).toEqual(['limit', 'siteName', 'site_rtCkTypeId', 'site_rtId']);
    const atRefresh: { variables: string[]; scope: unknown }[] = [];
    vi.spyOn(state, 'triggerRefresh').mockImplementation(() => {
      atRefresh.push({ variables: variableNames(), scope: state.resolveEntitySelectorScope('site') });
    });

    await saveWithout(fixture, 'site');

    expect(atRefresh).toEqual([{ variables: ['limit'], scope: { kind: 'unscoped' } }]);
    expect(state.getEntitySelectors()).toEqual([]);
  });

  it('keeps the pick, the variables and the scope of the remaining selector', async () => {
    const fixture = setup([SITE, YEAR]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    await pick(fixture, 'year', 'year-1');

    await saveWithout(fixture, 'site');

    expect(variableNames()).toEqual(['limit', 'yearName', 'year_rtCkTypeId', 'year_rtId']);
    expect(state.getEntitySelectors().map(s => [s.id, s.selectedRtId, s.selectedDisplayName]))
      .toEqual([['year', 'year-1', 'Display year-1']]);
    expect(state.resolveEntitySelectorScope('year')).toEqual({ kind: 'scoped', rtIds: ['year-1'] });
    expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'unscoped' });
  });

  it('removes the pick of the deleted selector from the URL and keeps the others', async () => {
    const fixture = setup([SITE, YEAR]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    await pick(fixture, 'year', 'year-1');
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/board?es_site=site-1&es_year=year-1');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await saveWithout(fixture, 'site');

    expect(navigate.mock.calls.map(c => String(c[0]))).toEqual(['/board?es_year=year-1']);
  });

  it('writes no default pick of a remaining selector into the URL', async () => {
    const fixture = setup([SITE, { ...YEAR, showInToolbar: false, defaultRtId: 'year-1' }]);
    await settle(fixture);
    expect(state.getEntitySelector('year')?.selectedRtId).toBe('year-1');
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/board?es_site=site-1&view=a');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await saveWithout(fixture, 'site');

    expect(navigate.mock.calls.map(c => String(c[0]))).toEqual(['/board?view=a']);
  });

  it('takes the deleted leader\'s pick from a follower: no pick without a default', async () => {
    const fixture = setup([SITE, FOLLOWER]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    expect(state.getEntitySelector('grid')?.selectedRtId).toBe('site-1');

    await saveWithout(fixture, 'site');

    expect(state.getEntitySelector('grid')?.selectedRtId).toBeUndefined();
    expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'unscoped' });
    expect(variableNames()).toEqual(['limit']);
  });

  it('takes the deleted leader\'s pick from a follower: its own default when it has one', async () => {
    const fixture = setup([SITE, { ...FOLLOWER, defaultRtId: 'site-9' }]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');

    await saveWithout(fixture, 'site');

    expect(state.getEntitySelector('grid')?.selectedRtId).toBe('site-9');
    expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'scoped', rtIds: ['site-9'] });
    expect(state.getVariables().find(v => v.name === 'gridName')?.value).toBe('Name of site-9');
  });

  it('takes the deleted leader\'s pick from a follower that stops following in the same save', async () => {
    const fixture = setup([SITE, { ...FOLLOWER, defaultRtId: 'site-9' }]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    // The editor writes an edited selector anew, without its pick.
    settingsResult = () => ({
      ...state.getCurrentSettings(),
      entitySelectors: [{ ...FOLLOWER, followsSelectorId: undefined, defaultRtId: 'site-9' }]
    });

    await fixture.componentInstance.openSettings();

    expect(state.getEntitySelector('grid')?.selectedRtId).toBe('site-9');
    expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'scoped', rtIds: ['site-9'] });
    expect(state.getVariables().find(v => v.name === 'gridName')?.value).toBe('Name of site-9');
  });

  it('leaves nothing behind when a leader and its follower with a default are deleted together', async () => {
    const fixture = setup([SITE, { ...FOLLOWER, defaultRtId: 'site-9' }]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');

    await saveWithout(fixture, 'site', 'grid');

    expect(variableNames()).toEqual(['limit']);
    expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'unscoped' });
  });

  it('keeps the own pick of a dependent selector when its leader is deleted', async () => {
    const fixture = setup([SITE, DEPENDENT]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    await pick(fixture, 'room', 'room-1');

    await saveWithout(fixture, 'site');

    expect(state.getEntitySelector('room')?.selectedRtId).toBe('room-1');
    expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'scoped', rtIds: ['room-1'] });
  });

  it('no longer asks for a pick of a dependent selector when its leader, or the dependent itself, is deleted', async () => {
    const fixture = setup([SITE, DEPENDENT]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'empty', reason: 'noPick' });

    await saveWithout(fixture, 'room');
    expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'unscoped' });

    state.updateEntitySelectors([...state.getEntitySelectors(), DEPENDENT]);
    await pick(fixture, 'site', 'site-1');
    expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'empty', reason: 'noPick' });

    await saveWithout(fixture, 'site');
    expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'unscoped' });
  });

  it('ignores a pick of the deleted selector that resolves after the save', async () => {
    const fixture = setup([SITE]);
    await settle(fixture);
    const late$ = new Subject<RuntimeEntityData>();
    fetchRuntimeEntity.mockReturnValueOnce(late$ as Observable<RuntimeEntityData>);
    const picking = pick(fixture, 'site', 'site-1');

    await saveWithout(fixture, 'site');
    late$.next(entity('site-1', 'Test/Site'));
    late$.complete();
    await picking;

    expect(variableNames()).toEqual(['limit']);
    expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'unscoped' });
  });

  it('keeps every selector and its pick when the settings carry no selector list', async () => {
    const fixture = setup([SITE]);
    await settle(fixture);
    await pick(fixture, 'site', 'site-1');
    settingsResult = () => ({ ...state.getCurrentSettings(), entitySelectors: undefined });

    await fixture.componentInstance.openSettings();

    expect(state.getEntitySelector('site')?.selectedRtId).toBe('site-1');
    expect(variableNames()).toEqual(['limit', 'siteName', 'site_rtCkTypeId', 'site_rtId']);
    expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['site-1'] });
  });
});
