import { TreeItemDataTyped } from '@meshmakers/shared-services';
import {
  ANY_ENTITY_RT_CK_TYPE_ID,
  BASIC_TREE_NODE_RT_CK_TYPE_ID,
  resolveCreateContext,
} from './runtime-browser-create-context';
import { BrowserItem } from './services/runtime-browser-state.service';

/** A tree entry as the Runtime Browser tree holds it; only the fields the create context reads matter. */
function entry(item: Record<string, unknown>, text = 'entry'): TreeItemDataTyped<BrowserItem> {
  return { text, item } as unknown as TreeItemDataTyped<BrowserItem>;
}

describe('resolveCreateContext', () => {
  it('offers every type derived from System/Entity at root level without a tree context', () => {
    expect(resolveCreateContext(null)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
    });
    expect(resolveCreateContext(undefined).derivedFromRtCkTypeId).toBe(ANY_ENTITY_RT_CK_TYPE_ID);
  });

  it('offers Basic/TreeNode types under a selected Basic/Tree entity and links the new entity to it', () => {
    const tree = entry({ ckTypeId: 'Basic/Tree', rtId: '65a000000000000000000001' }, 'Site');
    expect(resolveCreateContext(tree)).toEqual({
      parent: tree,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
    });
  });

  it('offers Basic/TreeNode types under a selected Basic/TreeNode entity', () => {
    const node = entry({ ckTypeId: 'Basic/TreeNode', rtId: '65a000000000000000000002' }, 'Floor 1');
    const context = resolveCreateContext(node);
    expect(context.derivedFromRtCkTypeId).toBe('Basic/TreeNode');
    expect(context.parent).toBe(node);
  });

  it('offers System/Entity types without a parent when an entity of another type is selected', () => {
    const building = entry({ ckTypeId: 'TestModel/Building', rtId: '65a000000000000000000003' }, 'HQ');
    expect(resolveCreateContext(building)).toEqual({
      parent: null,
      derivedFromRtCkTypeId: 'System/Entity',
    });
  });

  it('treats a CK type node (no rtId) as no tree context, also for the Basic/TreeNode type node', () => {
    const typeNode = entry({ ckTypeId: 'Basic/TreeNode' }, 'Basic/TreeNode');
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
