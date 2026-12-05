import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { CkTypeSelectorResult, CkTypeSelectorService } from '@meshmakers/octo-services';
import { Observable, of, throwError } from 'rxjs';
import {
  ANY_ENTITY_RT_CK_TYPE_ID,
  BASIC_TREE_NODE_RT_CK_TYPE_ID,
  BASIC_TREE_RT_CK_TYPE_ID,
  entityToOpenAfterCreate,
  isRuntimeEntitySelected,
  loadBasicTreeTypeIds,
  resolveCreateContext,
} from './runtime-browser-create-context';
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
    });
    const room = entry({ ckTypeId: 'TestModel/Room', rtId: '65a000000000000000000005' }, 'Room 1');
    expect(resolveCreateContext(room, basicTreeTypeIds).parent).toBe(room);
  });

  it('offers every type derived from System/Entity at root level without a tree context', () => {
    expect(resolveCreateContext(null)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
    });
    expect(resolveCreateContext(undefined).derivedFromRtCkTypeId).toBe(ANY_ENTITY_RT_CK_TYPE_ID);
  });

  it('offers tree node types under a selected tree entity and links the new entity to it', () => {
    const tree = entry({ ckTypeId: TREE, rtId: '65a000000000000000000001' }, 'Site');
    expect(resolveCreateContext(tree)).toEqual({
      parent: tree,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
    });
  });

  it('offers tree node types under a selected tree node entity', () => {
    const node = entry({ ckTypeId: NODE, rtId: '65a000000000000000000002' }, 'Floor 1');
    const context = resolveCreateContext(node);
    expect(context.derivedFromRtCkTypeId).toBe(NODE);
    expect(context.parent).toBe(node);
  });

  it('offers System/Entity types without a parent when an entity of another type is selected', () => {
    const building = entry({ ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000003' }, 'HQ');
    expect(resolveCreateContext(building)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
    });
  });

  it('treats a CK type node (no rtId) as no tree context, also for the tree node type node', () => {
    const typeNode = entry({ ckTypeId: NODE }, NODE);
    expect(resolveCreateContext(typeNode)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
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
});
