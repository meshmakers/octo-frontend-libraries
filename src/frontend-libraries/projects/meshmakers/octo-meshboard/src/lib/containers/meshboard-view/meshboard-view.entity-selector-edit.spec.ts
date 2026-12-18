import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DialogService, WindowService } from '@progress/kendo-angular-dialog';
import { CkModelService } from '@meshmakers/octo-services';
import { WindowStateService } from '@meshmakers/shared-ui';
import { of } from 'rxjs';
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
 * Editing an entity selector in the board settings: an edit that leaves the pick meaningful keeps it, resolved again
 * with the edited settings; an edit that takes it away clears it with its filter, and the selector starts as on a
 * fresh load of the board. The editor writes an edited selector anew, without its pick. Neutral fixtures only.
 */
describe('MeshBoardViewComponent — entity selectors edited in the settings', () => {
  const SITE: EntitySelectorConfig = {
    id: 'site',
    label: 'Site',
    ckTypeId: 'Test/Site',
    attributeMappings: [{ attributePath: 'name', variableName: 'siteName' }],
    showInToolbar: true
  };
  const PLANT: EntitySelectorConfig = {
    id: 'plant',
    label: 'Plant',
    ckTypeId: 'Test/Plant',
    attributeMappings: [],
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
  const ROOM_HOP = { roleId: 'System/ParentChild', direction: 'in' as const, targetCkTypeId: 'Test/Room' };
  const DEPENDENT: EntitySelectorConfig = {
    id: 'room',
    label: 'Room',
    ckTypeId: 'Test/Room',
    attributeMappings: [],
    showInToolbar: true,
    scopeSource: { selectorId: 'site', path: [ROOM_HOP] }
  };

  function entity(rtId: string, ckTypeId: string): RuntimeEntityData {
    return {
      rtId,
      ckTypeId,
      rtDisplayName: `Display ${rtId}`,
      attributes: [
        { attributeName: 'name', value: `Name of ${rtId}` },
        { attributeName: 'code', value: `Code of ${rtId}` }
      ],
      associations: []
    } as unknown as RuntimeEntityData;
  }

  /** Association targets of the fixtures: per role and target type. */
  const TARGETS: Record<string, string[]> = {
    'System/ParentChild|Test/Room': ['room-1', 'room-2'],
    'Test/Contains|Test/Room': ['room-2', 'room-3'],
    'System/ParentChild|Test/Zone': ['zone-1'],
    'System/ParentChild|Test/Device': ['dev-1', 'dev-2']
  };

  let state: MeshBoardStateService;
  let fetchRuntimeEntity: ReturnType<typeof vi.fn>;
  let fetchAssociationTargetRtIds: ReturnType<typeof vi.fn>;
  let settingsResult: () => unknown;
  let navigate: ReturnType<typeof vi.fn>;
  let url: string;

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
    fetchAssociationTargetRtIds = vi.fn((_sources: string[], _type: string, target: string, role: string) =>
      of(TARGETS[`${role}|${target}`] ?? []));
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
            fetchAssociationTargets: vi.fn((_rtId: string, _type: string, target: string, role: string) =>
              of((TARGETS[`${role}|${target}`] ?? []).map(rtId => ({ rtId })))),
            fetchAssociationTargetRtIds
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
    const router = TestBed.inject(Router);
    url = '/board';
    vi.spyOn(router, 'url', 'get').mockImplementation(() => url);
    navigate = vi.fn((target: string) => {
      url = String(target);
      return Promise.resolve(true);
    });
    vi.spyOn(router, 'navigateByUrl').mockImplementation(navigate as never);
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

  /** Saves the settings with the selector `id` edited as the editor writes it: anew, without its pick. */
  function saveEdited(fixture: Fixture, id: string, edit: (old: EntitySelectorConfig) => EntitySelectorConfig): Promise<void> {
    settingsResult = () => {
      const current = state.getCurrentSettings();
      return {
        ...current,
        entitySelectors: (current.entitySelectors ?? []).map(s => {
          if (s.id !== id) return s;
          const { selectedRtId: _rtId, selectedDisplayName: _name, ...stored } = s;
          return edit(stored);
        })
      };
    };
    return fixture.componentInstance.openSettings();
  }

  const selection = (id: string): [string | undefined, string | undefined] => {
    const s = state.getEntitySelector(id);
    return [s?.selectedRtId, s?.selectedDisplayName];
  };
  const variable = (name: string): string | undefined => state.getVariables().find(v => v.name === name)?.value;
  const variableNames = (): string[] => state.getVariables().map(v => v.name).sort();

  describe('an edit of label, filters, attribute mappings or child scope keeps the pick', () => {
    it('label: the toolbar shows the pick and the widgets reload once with its filter', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      url = '/board?es_site=site-1';
      navigate.mockClear();
      const atRefresh: { variables: string[]; scope: unknown; selection: unknown }[] = [];
      vi.spyOn(state, 'triggerRefresh').mockImplementation(() => {
        atRefresh.push({ variables: variableNames(), scope: state.resolveEntitySelectorScope('site'), selection: selection('site') });
      });

      await saveEdited(fixture, 'site', s => ({ ...s, label: 'Plant site' }));

      expect(atRefresh).toEqual([{
        variables: ['limit', 'siteName', 'site_rtCkTypeId', 'site_rtId'],
        scope: { kind: 'scoped', rtIds: ['site-1'] },
        selection: ['site-1', 'Display site-1']
      }]);
      expect(state.getEntitySelector('site')?.label).toBe('Plant site');
      expect(url).toBe('/board?es_site=site-1');
    });

    it('filters: the pick stays', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      await saveEdited(fixture, 'site', s => ({
        ...s, filters: [{ attributePath: 'name', operator: 'LIKE', comparisonValue: 'Name' } as never]
      }));

      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['site-1'] });
    });

    it('attribute mappings: the variables follow the new mappings without a reload', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      await saveEdited(fixture, 'site', s => ({ ...s, attributeMappings: [{ attributePath: 'code', variableName: 'siteCode' }] }));

      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
      expect(variableNames()).toEqual(['limit', 'siteCode', 'site_rtCkTypeId', 'site_rtId']);
      expect(variable('siteCode')).toBe('Code of site-1');
    });

    it('a variable name changed in place on the opened settings: the new variable is set without a reload', async () => {
      const fixture = setup([{ ...SITE, attributeMappings: SITE.attributeMappings.map(m => ({ ...m })) }]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      // The editor binds the name input to the mapping object it got from the settings it was opened with.
      await saveEdited(fixture, 'site', s => {
        s.attributeMappings[0].variableName = 'siteTitle';
        return s;
      });

      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
      expect(variableNames()).toEqual(['limit', 'siteTitle', 'site_rtCkTypeId', 'site_rtId']);
      expect(variable('siteTitle')).toBe('Name of site-1');
    });

    it('child scope: the widgets are scoped by the new child scope of the same pick', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      await saveEdited(fixture, 'site', s => ({
        ...s, childScope: { roleId: 'System/ParentChild', direction: 'in', targetCkTypeId: 'Test/Device' }
      }));

      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['dev-1', 'dev-2'] });
    });

    it('keeps the pick of a selector that was not edited, with no extra entity lookup', async () => {
      const fixture = setup([SITE, YEAR]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'year', 'year-1');
      fetchRuntimeEntity.mockClear();

      await saveEdited(fixture, 'site', s => ({ ...s, label: 'Plant site' }));

      expect(selection('year')).toEqual(['year-1', 'Display year-1']);
      expect(variable('yearName')).toBe('Name of year-1');
      expect(fetchRuntimeEntity.mock.calls.map(c => (c[0] as RuntimeEntityDataSource).rtId)).toEqual(['site-1']);
    });
  });

  describe('an edit of the CK type or the followed selector clears the pick and starts as on load', () => {
    it('CK type: pick, variables, scope and URL parameter go', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      url = '/board?es_site=site-1&view=a';

      await saveEdited(fixture, 'site', s => ({ ...s, ckTypeId: 'Test/Plant' }));

      expect(selection('site')).toEqual([undefined, undefined]);
      expect(variableNames()).toEqual(['limit']);
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'unscoped' });
      expect(url).toBe('/board?view=a');
    });

    it('CK type: the selector takes its new default, which is not pinned in the URL', async () => {
      const fixture = setup([SITE]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      url = '/board?es_site=site-1';

      await saveEdited(fixture, 'site', s => ({ ...s, ckTypeId: 'Test/Plant', defaultRtId: 'plant-9' }));

      expect(selection('site')).toEqual(['plant-9', 'Display plant-9']);
      expect(variable('site_rtId')).toBe('plant-9');
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['plant-9'] });
      expect(url).toBe('/board');
    });

    it('starts to follow: the old pick of another type goes, the leader\'s pick comes', async () => {
      const fixture = setup([SITE, YEAR]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'year', 'year-1');
      url = '/board?es_site=site-1&es_year=year-1';

      await saveEdited(fixture, 'year', s => ({ ...s, ckTypeId: 'Test/Site', showInToolbar: false, followsSelectorId: 'site' }));

      expect(selection('year')).toEqual(['site-1', 'Display site-1']);
      expect(variable('yearName')).toBe('Name of site-1');
      expect(variable('year_rtId')).toBe('site-1');
      expect(state.resolveEntitySelectorScope('year')).toEqual({ kind: 'scoped', rtIds: ['site-1'] });
      expect(url).toBe('/board?es_site=site-1');
    });

    it('stops following: the former leader\'s pick goes, no pick without a default', async () => {
      const fixture = setup([SITE, FOLLOWER]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      expect(selection('grid')).toEqual(['site-1', 'Display site-1']);

      await saveEdited(fixture, 'grid', s => ({ ...s, followsSelectorId: undefined, showInToolbar: true }));

      expect(selection('grid')).toEqual([undefined, undefined]);
      expect(variableNames()).toEqual(['limit', 'siteName', 'site_rtCkTypeId', 'site_rtId']);
      expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'unscoped' });
      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
    });

    it('stops following: the selector takes its own default', async () => {
      const fixture = setup([SITE, { ...FOLLOWER, defaultRtId: 'site-9' }]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      await saveEdited(fixture, 'grid', s => ({ ...s, followsSelectorId: undefined, showInToolbar: true }));

      expect(selection('grid')).toEqual(['site-9', 'Display site-9']);
      expect(variable('gridName')).toBe('Name of site-9');
      expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'scoped', rtIds: ['site-9'] });
    });

    it('follows another selector: takes that leader\'s pick', async () => {
      const fixture = setup([SITE, { ...PLANT, ckTypeId: 'Test/Site' }, FOLLOWER]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'plant', 'site-2');

      await saveEdited(fixture, 'grid', s => ({ ...s, followsSelectorId: 'plant' }));

      expect(selection('grid')).toEqual(['site-2', 'Display site-2']);
      expect(variable('gridName')).toBe('Name of site-2');
      expect(state.resolveEntitySelectorScope('grid')).toEqual({ kind: 'scoped', rtIds: ['site-2'] });
    });

    it('a dependent with a new CK type gets a new picker list and no old pick', async () => {
      const fixture = setup([SITE, DEPENDENT]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'room', 'room-1');
      expect(state.getPickerScopeState('room')).toEqual({ status: 'resolved', rtIds: ['room-1', 'room-2'] });

      const zoneHop = { ...ROOM_HOP, targetCkTypeId: 'Test/Zone' };
      await saveEdited(fixture, 'room', s => ({ ...s, ckTypeId: 'Test/Zone', scopeSource: { selectorId: 'site', path: [zoneHop] } }));

      expect(state.getPickerScopeState('room')).toEqual({ status: 'resolved', rtIds: ['zone-1'] });
      expect(selection('room')).toEqual([undefined, undefined]);
      expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'empty', reason: 'noPick' });
    });
  });

  describe('a changed default entity', () => {
    it('replaces the pick when the old default was the pick, and is not pinned in the URL', async () => {
      const fixture = setup([{ ...SITE, defaultRtId: 'site-9' }]);
      await settle(fixture);
      expect(selection('site')).toEqual(['site-9', 'Display site-9']);
      navigate.mockClear();

      await saveEdited(fixture, 'site', s => ({ ...s, defaultRtId: 'site-8' }));

      expect(selection('site')).toEqual(['site-8', 'Display site-8']);
      expect(variable('siteName')).toBe('Name of site-8');
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['site-8'] });
      expect(url).toBe('/board');
    });

    it('keeps a pick that is not the old default', async () => {
      const fixture = setup([{ ...SITE, defaultRtId: 'site-9' }]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');

      await saveEdited(fixture, 'site', s => ({ ...s, defaultRtId: 'site-8' }));

      expect(selection('site')).toEqual(['site-1', 'Display site-1']);
      expect(state.resolveEntitySelectorScope('site')).toEqual({ kind: 'scoped', rtIds: ['site-1'] });
    });
  });

  describe('a changed scope source', () => {
    it('keeps a pick that is inside the new scope', async () => {
      const fixture = setup([SITE, DEPENDENT]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'room', 'room-2');

      await saveEdited(fixture, 'room', s => ({ ...s, scopeSource: { selectorId: 'site', path: [{ ...ROOM_HOP, roleId: 'Test/Contains' }] } }));

      expect(state.getPickerScopeState('room')).toEqual({ status: 'resolved', rtIds: ['room-2', 'room-3'] });
      expect(selection('room')).toEqual(['room-2', 'Display room-2']);
      expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'scoped', rtIds: ['room-2'] });
    });

    it('drops a pick outside the new scope and its URL parameter', async () => {
      const fixture = setup([SITE, DEPENDENT]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      await pick(fixture, 'room', 'room-1');
      url = '/board?es_site=site-1&es_room=room-1';

      await saveEdited(fixture, 'room', s => ({ ...s, scopeSource: { selectorId: 'site', path: [{ ...ROOM_HOP, roleId: 'Test/Contains' }] } }));

      expect(selection('room')).toEqual([undefined, undefined]);
      expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'empty', reason: 'noPick' });
      expect(url).toBe('/board?es_site=site-1');
    });

    it('drops the picker list when the selector no longer depends on a selector', async () => {
      const fixture = setup([SITE, DEPENDENT]);
      await settle(fixture);
      await pick(fixture, 'site', 'site-1');
      expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'empty', reason: 'noPick' });

      await saveEdited(fixture, 'room', s => ({ ...s, scopeSource: undefined }));

      expect(state.getPickerScopeState('room')).toBeUndefined();
      expect(state.resolveEntitySelectorScope('room')).toEqual({ kind: 'unscoped' });
    });
  });
});
