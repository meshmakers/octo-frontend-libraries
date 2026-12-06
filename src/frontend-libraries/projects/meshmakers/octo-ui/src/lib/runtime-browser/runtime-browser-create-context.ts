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

/**
 * CK models the root-level Create picker leaves out: the platform's own `System` model and every model below it
 * (`System.Ui`, `System.Ai`, `System.Communication`, ...). A data app user creates entities of the tenant's models and
 * of `Basic`, not tenants, users or pipelines. This is a UI filter, not an authorization boundary: whether a user may
 * create an entity of a type is decided by the server.
 */
export const ROOT_LEVEL_EXCLUDED_CK_MODELS: readonly string[] = ['System'];

/** Where a new entity goes and which types the Create picker offers. */
export interface RuntimeBrowserCreateContext {
  /** The parent the new entity is linked to, or null for a root-level entity without a parent. */
  parent: TreeItemDataTyped<BrowserItem> | null;
  /** Base type that filters the Create picker and its Advanced Search. */
  derivedFromRtCkTypeId: string;
  /** CK models the Create picker and its Advanced Search leave out (a model and every model below it). */
  excludedCkModels: readonly string[];
  /**
   * A selected runtime entity that is no Basic tree entry: no parent of the new entity, but the create form presets
   * every required relation whose target type accepts it.
   */
  contextEntity?: CreateContextEntity;
}

/** An existing entity a new one is created in relation to (ckTypeId in RtCkTypeId format). */
export interface CreateContextEntity {
  ckTypeId: string;
  rtId: string;
  name?: string;
}

/** Create in relation to an existing entity (the entity detail page's "Add related entity", or a selected entity). */
export interface CreateRelatedContext {
  entity: CreateContextEntity;
  /** Offer only the types that can be related to the entity instead of the type selector. */
  relatedTypesOnly?: boolean;
}

/** Query parameter of the browser route that opens Create in relation to an entity (value: encoded entity id). */
export const CREATE_RELATED_TO_QUERY_PARAM = 'createRelatedTo';

/**
 * Decides the create context from the selected browser entry.
 *
 * - A selected runtime entity whose type is in `basicTreeTypeIds` (the tree and tree node types and every type
 *   derived from them, e.g. a city or a model's own node type): the new entity is a tree node child of it.
 * - Anything else (nothing selected, a CK model or type node, an entity of another type): the new entity is a
 *   root-level entity of any non-abstract type derived from `System/Entity`, without a parent, except the types of
 *   the `System` models ({@link ROOT_LEVEL_EXCLUDED_CK_MODELS}). Types a data model derives from `System/Entity`
 *   (e.g. a builder's types) can be created this way; the tree type is one of them.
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
      excludedCkModels: [],
    };
  }

  const context: RuntimeBrowserCreateContext = {
    parent: null,
    derivedFromRtCkTypeId: ANY_ENTITY_RT_CK_TYPE_ID,
    excludedCkModels: ROOT_LEVEL_EXCLUDED_CK_MODELS,
  };
  const rtId = (selectedItem?.item as { rtId?: unknown } | undefined)?.rtId;
  if (ckTypeId && typeof rtId === 'string') {
    // A selected entity that is no tree entry: root level, but its required relations to it are preset.
    context.contextEntity = { ckTypeId, rtId, name: selectedItem?.text ?? '' };
  }
  return context;
}

/**
 * The create context for a click on Create, or null when the selection changed while the Basic tree types loaded:
 * that click's create no longer fits what the tree shows, so the caller does nothing (a stale entry must never become
 * the parent of the new entity).
 *
 * @param selectedItem the entry selected when Create was clicked
 * @param currentSelection reads the entry selected now, after the load
 */
export async function prepareCreate(
  selectedItem: TreeItemDataTyped<BrowserItem> | null | undefined,
  currentSelection: () => TreeItemDataTyped<BrowserItem> | null | undefined,
  service: CkTypeSelectorService,
): Promise<RuntimeBrowserCreateContext | null> {
  const basicTreeTypeIds = isRuntimeEntitySelected(selectedItem) ? await loadBasicTreeTypeIds(service) : undefined;
  if (currentSelection() !== selectedItem) {
    return null;
  }
  return resolveCreateContext(selectedItem, basicTreeTypeIds);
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
 * Loads the tree type and every type derived from it (abstract ones included): the types the spatial tree shows as
 * roots. A failing query gives the tree type alone, with a console warning.
 */
export async function loadBasicTreeRootTypeIds(service: CkTypeSelectorService): Promise<ReadonlySet<string>> {
  const ids = new Set<string>([BASIC_TREE_RT_CK_TYPE_ID]);
  try {
    const result = await firstValueFrom(
      service.getDerivedCkTypes(BASIC_TREE_RT_CK_TYPE_ID, { ignoreAbstractTypes: false, includeSelf: true }),
    );
    result.items.forEach((item) => ids.add(item.rtCkTypeId));
  } catch (error) {
    console.warn('Could not load the Basic tree root types; only the tree type counts:', error);
  }
  return ids;
}

/**
 * The entity the browser opens after a create, as `ckTypeId@rtId`, or null to stay in the tree.
 *
 * A child created under a tree entry and a new tree root (the tree type or a type derived from it) show up in the
 * refreshed spatial tree. Any other root-level entity (e.g. a building of a builder's data model) is no tree root, so
 * the browser opens its detail view: otherwise a first-time user would not see what they just created.
 *
 * @param treeRootTypeIds the tree type and its derived types ({@link loadBasicTreeRootTypeIds}); the tree type itself
 *   always counts.
 */
export function entityToOpenAfterCreate(
  createdEntity: { rtId: string; ckTypeId: string } | null | undefined,
  treeRootTypeIds: ReadonlySet<string> = new Set<string>(),
): string | null {
  if (!createdEntity?.rtId || !createdEntity.ckTypeId) {
    return null;
  }
  if (createdEntity.ckTypeId === BASIC_TREE_RT_CK_TYPE_ID || treeRootTypeIds.has(createdEntity.ckTypeId)) {
    return null;
  }
  return `${createdEntity.ckTypeId}@${createdEntity.rtId}`;
}

/**
 * {@link entityToOpenAfterCreate} with the tree root types read from the tenant; asks the tenant only when a created
 * entity is named and is not the tree type itself.
 */
export async function resolveEntityToOpenAfterCreate(
  createdEntity: { rtId: string; ckTypeId: string } | null | undefined,
  service: CkTypeSelectorService,
): Promise<string | null> {
  if (entityToOpenAfterCreate(createdEntity) === null) {
    return null;
  }
  return entityToOpenAfterCreate(createdEntity, await loadBasicTreeRootTypeIds(service));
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
