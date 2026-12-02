import { Injectable, inject } from '@angular/core';
import {GetTreesDtoGQL} from '../../../graphQL/getTrees';
import {OctoGraphQlHierarchyDataSource} from '@meshmakers/octo-ui';
import {firstValueFrom} from 'rxjs';
import {RtEntityDto} from '@meshmakers/octo-services';
import {TreeItemData, TreeItemDataTyped} from '@meshmakers/shared-services';
import {formatTreeLoadMoreText, isTreePagingItem, QUERY_PAGE_LIMIT, readAllPages, TreePagingItem, TreePagingPayload} from '@meshmakers/shared-ui';
import {folderMoreIcon} from '@progress/kendo-svg-icons';
import {CkTypeMetaData, LevelMetaData, RtAssociationMetaData } from '@meshmakers/octo-services';
import {computer} from '../../../custom-svg-icons';
import {map} from 'rxjs/operators';
import {GetTreeNodesDtoGQL} from '../../../graphQL/getTreeNodes';


/** Roots per page; the platform refuses pages above 1000 (QUERY_PAGE_LIMIT). */
const ROOT_PAGE_SIZE = 100;

/** A tree entry of the demo: an entity, or the "Load more" entry of the roots. */
type DemoTreeItem = RtEntityDto | TreePagingPayload;

/** Where the next page of roots starts: the cursor after the last loaded root and the count so far. */
interface RootCursor {
  after: string;
  loaded: number;
}

@Injectable({
  providedIn: 'root'
})
export class TreeDemoDataSource extends OctoGraphQlHierarchyDataSource<DemoTreeItem> {
  private readonly getTreesDtoGQL = inject(GetTreesDtoGQL);
  private readonly getTreeNodesDtoGQL = inject(GetTreeNodesDtoGQL);


  private static readonly levelMetaData: LevelMetaData[] = [
    new LevelMetaData('Basic/Tree',
      [
        new RtAssociationMetaData('System/ParentChild', 'Basic/TreeNode')
      ],
      [
        new RtAssociationMetaData('System/ParentChild', 'Basic/TreeNode'),
        new RtAssociationMetaData('Basic/RelatedClassification', 'Basic/Asset')
      ]
    ),
    new LevelMetaData('*',
      [
        new RtAssociationMetaData('System/ParentChild', 'Basic/TreeNode'),
        new RtAssociationMetaData('Basic/RelatedClassification', 'Basic/Asset')
      ],
      [
        new RtAssociationMetaData('System/ParentChild', 'Basic/TreeNode'),
        new RtAssociationMetaData('Basic/RelatedClassification', 'Basic/Asset')
      ]
    )
  ];

  private static readonly ckTypeMetaData: CkTypeMetaData[] = [
    new CkTypeMetaData('Basic/Tree', 'Tree', 'Tree', folderMoreIcon)
  ];


  public override async fetchChildren(treeItem: TreeItemDataTyped<DemoTreeItem>): Promise<TreeItemDataTyped<DemoTreeItem>[]> {
    if (isTreePagingItem(treeItem)) {
      return [];
    }
    const item = treeItem as TreeItemDataTyped<RtEntityDto>;

    let metaData = TreeDemoDataSource.levelMetaData.find(x => x.ckTypeId === item.item.ckTypeId);
    if (!metaData) {
      metaData = TreeDemoDataSource.levelMetaData.find(x => x.ckTypeId === '*');
    }
    if (!metaData) {
      return [];
    }
    const mergedResultsMap: Record<string, TreeItemDataTyped<RtEntityDto>> = {};

    for (const directRole of metaData.directRoles) {
      const rtEntitiesOrigins = new Array<RtEntityDto>();

      for (const indirectRole of metaData.indirectRoles) {
        // Every child, page by page (at most QUERY_PAGE_LIMIT per request, AB#9825).
        let result: unknown = null;
        const children = await readAllPages(async after => {
          const page = await firstValueFrom(this.getTreeNodesDtoGQL.fetch({variables: {
            rtId: item.item.rtId,
            ckTypeId: item.item.ckTypeId,
            directRoleId: directRole.roleId,
            directTargetCkTypeId: directRole.ckTypeId,
            indirectRoleId: indirectRole.roleId,
            indirectTargetCkTypeId: indirectRole.ckTypeId,
            first: QUERY_PAGE_LIMIT,
            after
          }}).pipe(
            map(r => r.data?.runtime?.runtimeEntities?.items?.at(0))
          ));
          if (after === null) {
            result = page;
          }
          return page?.associations?.targets;
        });

        if (result) {
          const entity = result as RtEntityDto;
          rtEntitiesOrigins.push({
            ...entity,
            associations: {...entity.associations, targets: {...entity.associations?.targets, items: children}}
          } as RtEntityDto);
        }
      }

      for (const root of rtEntitiesOrigins) {

        if (!root?.associations?.targets?.items) {
          continue;
        }

        for (const child of root.associations.targets.items) {
          if (!child?.rtId || !child?.ckTypeId) {
            return [];
          }
          const rtId = child?.rtId;

          if (!mergedResultsMap[rtId]) {
            // Add a new object to the map
            let metaData = TreeDemoDataSource.ckTypeMetaData.find(x => x.ckTypeId === child?.ckTypeId);
            if (!metaData) {
              metaData = new CkTypeMetaData(child?.ckTypeId, child?.ckTypeId, child?.ckTypeId, computer);
            }

            const text = child.attributes?.items?.find(x=> x?.attributeName === 'name')?.value;
            const tooltip = child.attributes?.items?.find(x=> x?.attributeName === 'description')?.value;

            mergedResultsMap[rtId] = new TreeItemDataTyped<RtEntityDto>(
              child.rtId,
              text,
              tooltip,
              child,
              metaData.svgIcon,
              (child?.associations?.targets?.totalCount ?? 0) > 0
            );
          } else {
            // Sum up associations totalCount, if an object already exists
            mergedResultsMap[rtId].expandable ||= (child?.associations?.targets?.totalCount ?? 0) > 0;
          }
        }
      }
    }

    return Object.values(mergedResultsMap);
  }

  public override async fetchRootNodes(): Promise<TreeItemDataTyped<DemoTreeItem>[]> {
    return this.fetchRootPage(null, 0);
  }

  /** The next page of roots for the "Load more" entry (see TreePagingItem in @meshmakers/shared-ui). */
  public override async fetchMore(item: TreeItemData): Promise<TreeItemData[]> {
    if (!isTreePagingItem(item)) {
      return [];
    }
    const cursor = item.cursor as RootCursor;
    return this.fetchRootPage(cursor.after, cursor.loaded);
  }

  /**
   * One page of Basic/Tree roots (first <= 1000, cursor `after`), followed by a "Load more" entry when
   * more exist. This is the paging pattern to copy: never read a whole type in one request.
   */
  private async fetchRootPage(after: string | null, loaded: number): Promise<TreeItemDataTyped<DemoTreeItem>[]> {
    const r = await firstValueFrom(this.getTreesDtoGQL.fetch({variables: {ckTypeId: 'Basic/Tree', first: ROOT_PAGE_SIZE, after}}));
    const connection = r.data?.runtime?.runtimeEntities;
    const result = new Array<TreeItemDataTyped<DemoTreeItem>>();
    for (const item of connection?.items as RtEntityDto[] ?? []) {

      let metaData = TreeDemoDataSource.ckTypeMetaData.find(x => x.ckTypeId === item?.ckTypeId);
      if (!metaData) {
        metaData = new CkTypeMetaData(item?.ckTypeId, item?.ckTypeId, item?.ckTypeId, computer);
      }

      const text = item.attributes?.items?.find(x=> x?.attributeName === 'name')?.value;
      const tooltip = item.attributes?.items?.find(x=> x?.attributeName === 'description')?.value;

      result.push(new TreeItemDataTyped<DemoTreeItem>(item.rtId, text, tooltip, item, metaData.svgIcon, true));
    }
    const shown = loaded + result.length;
    const endCursor = connection?.pageInfo?.endCursor;
    if (connection?.pageInfo?.hasNextPage && endCursor && result.length > 0) {
      result.push(new TreePagingItem<RootCursor>(`roots-more-${shown}`, 'loadMore',
        formatTreeLoadMoreText('Load more ({loaded} of {total})', shown, connection.totalCount ?? shown),
        {after: endCursor, loaded: shown}));
    }
    return result;
  }
}
