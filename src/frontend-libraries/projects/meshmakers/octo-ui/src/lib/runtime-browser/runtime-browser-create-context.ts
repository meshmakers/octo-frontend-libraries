import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { CkTypeSelectorService } from '@meshmakers/octo-services';
import { firstValueFrom } from 'rxjs';
import { BrowserItem } from './services/runtime-browser-state.service';

/** Base type of every entity type: the Create picker offers its non-abstract derived types without a tree context. */
export const ANY_ENTITY_RT_CK_TYPE_ID = 'System/Entity';

/** Root type of the Basic tree. */
export const BASIC_TREE_RT_CK_TYPE_ID = 'Basic/Tree';

/** Child type of the Basic tree: the Create picker offers its derived types under a selected Basic tree entry. */
export const BASIC_TREE_NODE_RT_CK_TYPE_ID = 'Basic/TreeNode';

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
 * - A selected runtime entity whose type is in `basicTreeTypeIds` (the tree and tree node types and every type
 *   derived from them, e.g. a city or a model's own node type): the new entity is a tree node child of it.
 * - Anything else (nothing selected, a CK model or type node, an entity of another type): the new entity is a
 *   root-level entity of any non-abstract type derived from `System/Entity`, without a parent. Types a data model
 *   derives from `System/Entity` (e.g. a builder's types) can be created this way; the tree type is one of them.
 *
 * @param basicTreeTypeIds the Basic tree types of the tenant ({@link loadBasicTreeTypeIds}); the tree and tree node
 *   types themselves always count.
 */
export function resolveCreateContext(
  selectedItem: TreeItemDataTyped<BrowserItem> | null | undefined,
  basicTreeTypeIds: ReadonlySet<string> = new Set<string>(),
): RuntimeBrowserCreateContext {
  const ckTypeId = runtimeEntityCkTypeId(selectedItem?.item);
  if (selectedItem && ckTypeId && isBasicTreeType(ckTypeId, basicTreeTypeIds)) {
    return {
      parent: selectedItem,
      derivedFromRtCkTypeId: BASIC_TREE_NODE_RT_CK_TYPE_ID,
    };
  }

  return { parent: null, derivedFromRtCkTypeId: ANY_ENTITY_RT_CK_TYPE_ID };
}

/**
 * True when the selected entry is a runtime entity (it has an rtId) that may be a Basic tree entry, so the caller
 * has to load the Basic tree types first. CK model and type nodes carry no rtId.
 */
export function isRuntimeEntitySelected(selectedItem: TreeItemDataTyped<BrowserItem> | null | undefined): boolean {
  return runtimeEntityCkTypeId(selectedItem?.item) !== null;
}

/**
 * Loads the tree and tree node types and every type derived from them (abstract ones included) in the tenant.
 * A tenant without the Basic model gives the two names alone (no entity can have a derived type then). A failing
 * query gives them too, with a console warning: a selected entity of a derived type (e.g. a city) is then treated
 * as no tree entry and Create falls back to root level for that one attempt.
 */
export async function loadBasicTreeTypeIds(service: CkTypeSelectorService): Promise<ReadonlySet<string>> {
  const ids = new Set<string>([BASIC_TREE_RT_CK_TYPE_ID, BASIC_TREE_NODE_RT_CK_TYPE_ID]);
  const options = { ignoreAbstractTypes: false, includeSelf: true };
  const results = await Promise.allSettled([
    firstValueFrom(service.getDerivedCkTypes(BASIC_TREE_RT_CK_TYPE_ID, options)),
    firstValueFrom(service.getDerivedCkTypes(BASIC_TREE_NODE_RT_CK_TYPE_ID, options)),
  ]);
  for (const result of results) {
    if (result.status === 'fulfilled') {
      result.value.items.forEach((item) => ids.add(item.rtCkTypeId));
    } else {
      console.warn('Could not load the Basic tree types; only the tree and tree node types count:', result.reason);
    }
  }
  return ids;
}

/**
 * The entity the browser opens after a create, as `ckTypeId@rtId`, or null to stay in the tree.
 *
 * A child created under a tree entry and a new tree root show up in the refreshed tree. Any other root-level entity
 * (e.g. a building of a builder's data model) is no tree root, so the browser opens its detail view: otherwise a
 * first-time user would not see what they just created.
 */
export function entityToOpenAfterCreate(
  createdEntity: { rtId: string; ckTypeId: string } | null | undefined,
): string | null {
  if (!createdEntity?.rtId || !createdEntity.ckTypeId) {
    return null;
  }
  if (createdEntity.ckTypeId === BASIC_TREE_RT_CK_TYPE_ID) {
    return null;
  }
  return `${createdEntity.ckTypeId}@${createdEntity.rtId}`;
}

function isBasicTreeType(ckTypeId: string, basicTreeTypeIds: ReadonlySet<string>): boolean {
  return (
    ckTypeId === BASIC_TREE_RT_CK_TYPE_ID ||
    ckTypeId === BASIC_TREE_NODE_RT_CK_TYPE_ID ||
    basicTreeTypeIds.has(ckTypeId)
  );
}

/** The CK type of a runtime entity (it has an rtId), or null for anything else (CK model and type nodes). */
function runtimeEntityCkTypeId(item: BrowserItem | null | undefined): string | null {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const candidate = item as { ckTypeId?: unknown; rtId?: unknown };
  if (
    typeof candidate.rtId === 'string' &&
    candidate.rtId.length > 0 &&
    typeof candidate.ckTypeId === 'string' &&
    candidate.ckTypeId.length > 0
  ) {
    return candidate.ckTypeId;
  }
  return null;
}
