import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { arrowRotateCwIcon, moreHorizontalIcon } from '@progress/kendo-svg-icons';

/**
 * What a paging entry at the end of a tree level stands for (AB#8909):
 * - `loadMore`: more entries exist; activating it loads the next page.
 * - `error`: loading a page failed; activating it retries that page.
 */
export type TreePagingItemKind = 'loadMore' | 'error';

/**
 * The `item` of a {@link TreePagingItem}. A data source whose item type is a union adds it to that
 * union, so its paging entries are `TreeItemDataTyped` of its own item type.
 */
export interface TreePagingPayload {
  isTreePagingItem: true;
  kind: TreePagingItemKind;
}

/**
 * Synthetic tree entry at the end of a level that loads the next page of that level on demand.
 *
 * The platform serves at most 1000 entries per request (`QUERY_PAGE_LIMIT`, AB#8793), so a tree
 * level with more entries is loaded page by page. A data source appends this entry after a page when
 * more entries exist (`loadMore`) or puts it instead of a page that failed (`error`). `mm-tree-view`
 * never selects it: a click, Enter or Space asks the data source for that page
 * (`HierarchyDataSource.fetchMore`) and replaces the entry with the answer.
 *
 * `cursor` is opaque to the tree; the data source that created the entry reads it back.
 */
export class TreePagingItem<TCursor = unknown> extends TreeItemDataTyped<TreePagingPayload> {
  /** Set while the tree waits for the page; the tree shows {@link loadingText} meanwhile. */
  public loading = false;

  constructor(
    id: string,
    public readonly kind: TreePagingItemKind,
    text: string,
    public readonly cursor: TCursor,
    public readonly loadingText = 'Loading…',
  ) {
    super(
      id,
      text,
      text,
      { isTreePagingItem: true, kind },
      kind === 'error' ? arrowRotateCwIcon : moreHorizontalIcon,
      false,
    );
  }
}

/** True for the paging entry of a tree level (see {@link TreePagingItem}). */
export function isTreePagingItem(item: unknown): item is TreePagingItem {
  return item instanceof TreePagingItem;
}

/**
 * Formats the "load more" text of a paging entry: `{loaded}` and `{total}` in the template are
 * replaced by the counts, e.g. `'Load more ({loaded} of {total})'` -> `'Load more (100 of 2500)'`.
 */
export function formatTreeLoadMoreText(template: string, loaded: number, total: number): string {
  return template.replace('{loaded}', String(loaded)).replace('{total}', String(total));
}
