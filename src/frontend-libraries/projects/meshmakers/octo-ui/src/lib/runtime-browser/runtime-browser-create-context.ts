import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { BrowserItem } from './services/runtime-browser-state.service';

/** Base type of every entity type: the Create picker offers its non-abstract derived types without a tree context. */
export const ANY_ENTITY_RT_CK_TYPE_ID = 'System/Entity';

/** Child type of the Basic tree: the Create picker offers its derived types under a selected Basic tree entry. */
export const BASIC_TREE_NODE_RT_CK_TYPE_ID = 'Basic/TreeNode';

/** The entity types that form the Basic tree: a new entry under one of them is a Basic tree node. */
const BASIC_TREE_RT_CK_TYPE_IDS: ReadonlySet<string> = new Set([
  'Basic/Tree',
  BASIC_TREE_NODE_RT_CK_TYPE_ID,
]);

/** Where a new entity goes and which types the Create picker offers. */
export interface RuntimeBrowserCreateContext {
  /** The parent the new entity is linked to, or null for a root-level entity without a parent. */
  parent: TreeItemDataTyped<BrowserItem> | null;
  /** Base type that filters the Create picker and its Advanced Search. */
  derivedFromRtCkTypeId: string;
}

/**
 * Decides the create context from the selected browser entry.
 *
 * - A selected Basic tree entity (`Basic/Tree` or `Basic/TreeNode`): the new entity is a `Basic/TreeNode` child of it.
 * - Anything else (nothing selected, a CK model or type node, an entity of another type): the new entity is a
 *   root-level entity of any non-abstract type derived from `System/Entity`, without a parent. Types a data model
 *   derives from `System/Entity` (e.g. a builder's types) can be created this way; `Basic/Tree` is one of them.
 */
export function resolveCreateContext(
  selectedItem: TreeItemDataTyped<BrowserItem> | null | undefined,
): RuntimeBrowserCreateContext {
  if (selectedItem && isBasicTreeEntity(selectedItem.item)) {
    return {
      parent: selectedItem,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
    };
  }

  return { parent: null, derivedFromRtCkTypeId: ANY_ENTITY_RT_CK_TYPE_ID };
}

/** True for a runtime entity (it has an rtId) of a Basic tree type; CK type nodes carry no rtId. */
function isBasicTreeEntity(item: BrowserItem | null | undefined): boolean {
  if (!item || typeof item !== 'object') {
    return false;
  }
  const candidate = item as { ckTypeId?: unknown; rtId?: unknown };
  return (
    typeof candidate.rtId === 'string' &&
    candidate.rtId.length > 0 &&
    typeof candidate.ckTypeId === 'string' &&
    BASIC_TREE_RT_CK_TYPE_IDS.has(candidate.ckTypeId)
  );
}
