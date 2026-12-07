import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { CkTypeSelectorResult, CkTypeSelectorService } from '@meshmakers/octo-services';
import { Observable, of, throwError } from 'rxjs';
import {
  ANY_ENTITY_RT_CK_TYPE_ID,
  BASIC_TREE_NODE_RT_CK_TYPE_ID,
  BASIC_TREE_RT_CK_TYPE_ID,
  entityToOpenAfterCreate,
  isRuntimeEntitySelected,
  loadBasicTreeRootTypeIds,
  loadBasicTreeTypeIds,
  prepareCreate,
  resolveCreateContext,
  resolveEntityToOpenAfterCreate,
  ROOT_LEVEL_EXCLUDED_CK_MODELS,
} from './runtime-browser-create-context';
import { isInExcludedCkModel } from '../ck-type-selector-input/excluded-ck-models';
import { BrowserItem } from './services/runtime-browser-state.service';

const TREE = BASIC_TREE_RT_CK_TYPE_ID;
const NODE = BASIC_TREE_NODE_RT_CK_TYPE_ID;

/** A tree entry as the Runtime Browser tree holds it; only the fields the create context reads matter. */
function entry(item: Record<string, unknown>, text = 'entry'): TreeItemDataTyped<BrowserItem> {
  return { text, item } as unknown as TreeItemDataTyped<BrowserItem>;
}

function result(...rtCkTypeIds: string[]): CkTypeSelectorResult {
  return {
    items: rtCkTypeIds.map((rtCkTypeId) => ({
      fullName: `${rtCkTypeId}-1`,
      rtCkTypeId,
      isAbstract: false,
      isFinal: false,
    })),
    totalCount: rtCkTypeIds.length,
  };
}

function serviceReturning(
  byBase: Record<string, () => Observable<CkTypeSelectorResult>>,
): { service: CkTypeSelectorService; getDerivedCkTypes: ReturnType<typeof vi.fn> } {
  const getDerivedCkTypes = vi.fn((base: string) => byBase[base]());
  return { service: { getDerivedCkTypes } as unknown as CkTypeSelectorService, getDerivedCkTypes };
}

describe('loadBasicTreeTypeIds', () => {
  it('returns the tree and tree node types and every type derived from them, abstract ones included', async () => {
    const { service, getDerivedCkTypes } = serviceReturning({
      [TREE]: () => of(result(TREE)),
      [NODE]: () => of(result(NODE, 'TestModel/City', 'TestModel/Room')),
    });
    const ids = await loadBasicTreeTypeIds(service);
    expect([...ids].sort()).toEqual([TREE, NODE, 'TestModel/City', 'TestModel/Room'].sort());
    expect(getDerivedCkTypes).toHaveBeenCalledWith(NODE, { ignoreAbstractTypes: false, includeSelf: true });
  });

  it('falls back to the tree and tree node types when the query fails (e.g. no Basic model)', async () => {
    const { service } = serviceReturning({
      [TREE]: () => throwError(() => new Error('unknown type')),
      [NODE]: () => throwError(() => new Error('unknown type')),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ids = await loadBasicTreeTypeIds(service);
    expect([...ids].sort()).toEqual([TREE, NODE].sort());
  });
});

describe('isRuntimeEntitySelected', () => {
  it('is true only for a runtime entity (it has an rtId)', () => {
    expect(isRuntimeEntitySelected(null)).toBe(false);
    expect(isRuntimeEntitySelected(entry({ ckTypeId: 'TestModel/Building' }))).toBe(false);
    expect(isRuntimeEntitySelected(entry({ isCkModelsRoot: true }))).toBe(false);
    expect(isRuntimeEntitySelected(entry({ ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000003' }))).toBe(true);
  });
});

describe('resolveCreateContext', () => {
  it('offers tree node types under a selected entity whose type derives from the tree node type', () => {
    const basicTreeTypeIds = new Set([TREE, NODE, 'TestModel/City', 'TestModel/Room']);
    const city = entry({ ckTypeId: 'TestModel/City', rtId: '65a000000000000000000004' }, 'Salzburg');
    expect(resolveCreateContext(city, basicTreeTypeIds)).toEqual({
      parent: city,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
      excludedCkModels: [],
    });
    const room = entry({ ckTypeId: 'TestModel/Room', rtId: '65a000000000000000000005' }, 'Room 1');
    expect(resolveCreateContext(room, basicTreeTypeIds).parent).toBe(room);
  });

  it('offers every type derived from System/Entity at root level without a tree context', () => {
    expect(resolveCreateContext(null)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
      excludedCkModels: ['System'],
    });
    expect(resolveCreateContext(undefined).derivedFromRtCkTypeId).toBe(ANY_ENTITY_RT_CK_TYPE_ID);
  });

  it('offers tree node types under a selected tree entity and links the new entity to it', () => {
    const tree = entry({ ckTypeId: TREE, rtId: '65a000000000000000000001' }, 'Site');
    expect(resolveCreateContext(tree)).toEqual({
      parent: tree,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
      excludedCkModels: [],
    });
  });

  it('offers tree node types under a selected tree node entity', () => {
    const node = entry({ ckTypeId: NODE, rtId: '65a000000000000000000002' }, 'Floor 1');
    const context = resolveCreateContext(node);
    expect(context.derivedFromRtCkTypeId).toBe(NODE);
    expect(context.parent).toBe(node);
  });

  it('offers System/Entity types without a parent when an entity of another type is selected, with it as context', () => {
    const building = entry({ ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000003' }, 'HQ');
    expect(resolveCreateContext(building)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
      excludedCkModels: ['System'],
      // The create form presets the required relations whose target accepts the selected entity.
      contextEntity: { ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000003', name: 'HQ' },
    });
  });

  it('gives no context entity for a tree parent, nothing selected or a CK type node', () => {
    const tree = entry({ ckTypeId: TREE, rtId: '65a000000000000000000001' }, 'Site');
    expect(resolveCreateContext(tree).contextEntity).toBeUndefined();
    expect(resolveCreateContext(null).contextEntity).toBeUndefined();
    expect(resolveCreateContext(entry({ ckTypeId: 'TestModel/Building' }, 'Building')).contextEntity).toBeUndefined();
  });

  it('treats a CK type node (no rtId) as no tree context, also for the tree node type node', () => {
    const typeNode = entry({ ckTypeId: NODE }, NODE);
    expect(resolveCreateContext(typeNode)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
      excludedCkModels: ['System'],
    });
  });

  it('treats a CK model node as no tree context', () => {
    const modelNode = entry({ isCkModelsRoot: true }, 'Models');
    expect(resolveCreateContext(modelNode).derivedFromRtCkTypeId).toBe('System/Entity');
  });
});

describe('entityToOpenAfterCreate', () => {
  it('opens a new root-level entity that is no tree root, e.g. a building', () => {
    expect(entityToOpenAfterCreate({ ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000006' })).toBe(
      'TestModel/Building@65a000000000000000000006',
    );
  });

  it('stays in the tree for a new tree root, which the refreshed tree shows', () => {
    expect(entityToOpenAfterCreate({ ckTypeId: TREE, rtId: '65a000000000000000000007' })).toBeNull();
  });

  it('stays in the tree when no created entity is named (child create, failed create)', () => {
    expect(entityToOpenAfterCreate(undefined)).toBeNull();
    expect(entityToOpenAfterCreate({ ckTypeId: '', rtId: '65a000000000000000000008' })).toBeNull();
    expect(entityToOpenAfterCreate({ ckTypeId: 'TestModel/Building', rtId: '' })).toBeNull();
  });

  it('stays in the tree for a new root of a type derived from the tree type', () => {
    const roots = new Set([TREE, 'TestModel/Plant']);
    expect(entityToOpenAfterCreate({ ckTypeId: 'TestModel/Plant', rtId: '65a000000000000000000009' }, roots)).toBeNull();
    expect(entityToOpenAfterCreate({ ckTypeId: 'TestModel/Building', rtId: '65a00000000000000000000a' }, roots)).toBe(
      'TestModel/Building@65a00000000000000000000a',
    );
  });
});

describe('root-level exclusion of the System models', () => {
  it('leaves out System and every model below it at root level, so System/Tenant is not offered', () => {
    const { excludedCkModels } = resolveCreateContext(null);
    expect(excludedCkModels).toBe(ROOT_LEVEL_EXCLUDED_CK_MODELS);
    expect(isInExcludedCkModel('System/Tenant', excludedCkModels)).toBe(true);
    expect(isInExcludedCkModel('System.Ui/Dashboard', excludedCkModels)).toBe(true);
    expect(isInExcludedCkModel('System.Communication/Pipeline', excludedCkModels)).toBe(true);
  });

  it('keeps Basic and the tenant models at root level', () => {
    const { excludedCkModels } = resolveCreateContext(null);
    expect(isInExcludedCkModel(TREE, excludedCkModels)).toBe(false);
    expect(isInExcludedCkModel('TestModel/Building', excludedCkModels)).toBe(false);
  });

  it('excludes nothing under a Basic tree entry (only tree node types are offered there)', () => {
    const tree = entry({ ckTypeId: TREE, rtId: '65a00000000000000000000b' }, 'Site');
    expect(resolveCreateContext(tree).excludedCkModels).toEqual([]);
  });
});

describe('prepareCreate', () => {
  it('gives the root-level context without asking the tenant when nothing is selected', async () => {
    const { service, getDerivedCkTypes } = serviceReturning({});
    const context = await prepareCreate(null, () => null, service);
    expect(context).toEqual({
      parent: null,
      derivedFromRtCkTypeId: ANY_ENTITY_RT_CK_TYPE_ID,
      excludedCkModels: ROOT_LEVEL_EXCLUDED_CK_MODELS,
    });
    expect(getDerivedCkTypes).not.toHaveBeenCalled();
  });

  it('links the new entity to a selected entity of a type derived from the tree node type', async () => {
    const { service } = serviceReturning({
      [TREE]: () => of(result(TREE)),
      [NODE]: () => of(result(NODE, 'TestModel/City')),
    });
    const city = entry({ ckTypeId: 'TestModel/City', rtId: '65a00000000000000000000c' }, 'Salzburg');
    const context = await prepareCreate(city, () => city, service);
    expect(context?.parent).toBe(city);
    expect(context?.derivedFromRtCkTypeId).toBe(NODE);
  });

  it('does nothing when the selection changed while the tree types loaded (no stale parent)', async () => {
    const { service } = serviceReturning({
      [TREE]: () => of(result(TREE)),
      [NODE]: () => of(result(NODE, 'TestModel/City')),
    });
    const city = entry({ ckTypeId: 'TestModel/City', rtId: '65a00000000000000000000d' }, 'Salzburg');
    const other = entry({ ckTypeId: 'TestModel/City', rtId: '65a00000000000000000000e' }, 'Wien');
    expect(await prepareCreate(city, () => other, service)).toBeNull();
    expect(await prepareCreate(city, () => null, service)).toBeNull();
  });
});

describe('loadBasicTreeRootTypeIds', () => {
  it('returns the tree type and every type derived from it', async () => {
    const { service, getDerivedCkTypes } = serviceReturning({ [TREE]: () => of(result(TREE, 'TestModel/Plant')) });
    const ids = await loadBasicTreeRootTypeIds(service);
    expect([...ids].sort()).toEqual([TREE, 'TestModel/Plant'].sort());
    expect(getDerivedCkTypes).toHaveBeenCalledWith(TREE, { ignoreAbstractTypes: false, includeSelf: true });
  });

  it('falls back to the tree type when the query fails', async () => {
    const { service } = serviceReturning({ [TREE]: () => throwError(() => new Error('unknown type')) });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect([...(await loadBasicTreeRootTypeIds(service))]).toEqual([TREE]);
  });
});

describe('resolveEntityToOpenAfterCreate', () => {
  it('opens a new building and stays in the tree for a new root of a derived tree type', async () => {
    const { service } = serviceReturning({ [TREE]: () => of(result(TREE, 'TestModel/Plant')) });
    expect(
      await resolveEntityToOpenAfterCreate({ ckTypeId: 'TestModel/Building', rtId: '65a00000000000000000000f' }, service),
    ).toBe('TestModel/Building@65a00000000000000000000f');
    expect(
      await resolveEntityToOpenAfterCreate({ ckTypeId: 'TestModel/Plant', rtId: '65a000000000000000000010' }, service),
    ).toBeNull();
  });

  it('asks the tenant nothing for a child create or a new tree', async () => {
    const { service, getDerivedCkTypes } = serviceReturning({});
    expect(await resolveEntityToOpenAfterCreate(undefined, service)).toBeNull();
    expect(await resolveEntityToOpenAfterCreate({ ckTypeId: TREE, rtId: '65a000000000000000000011' }, service)).toBeNull();
    expect(getDerivedCkTypes).not.toHaveBeenCalled();
  });
});
