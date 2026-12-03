import {TreeItemData} from '@meshmakers/shared-services';

export abstract class HierarchyDataSource {

  protected expandAllByDefault = false;

  public hasChildren(item: TreeItemData): boolean{
    return item.expandable;
  }

  public isExpanded(item: TreeItemData): boolean{
    return item.isExpanded || this.expandAllByDefault;
  }

  public abstract fetchChildren(item: TreeItemData): Promise<TreeItemData[]>;

  public abstract fetchRootNodes(): Promise<TreeItemData[]>;

  /**
   * Loads the page a paging entry stands for (`TreePagingItem`, AB#8909) and returns what replaces
   * the entry in its level: the entries of the next page, followed by a new paging entry when still
   * more exist, or an `error` paging entry when the page failed. A data source that never creates
   * paging entries keeps this default.
   */
  public fetchMore(_item: TreeItemData): Promise<TreeItemData[]> {
    return Promise.resolve([]);
  }
}

