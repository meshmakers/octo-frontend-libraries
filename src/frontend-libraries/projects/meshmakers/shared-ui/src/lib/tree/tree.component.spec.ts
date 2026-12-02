import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { TreeItemData, TreeItemDataTyped } from '@meshmakers/shared-services';
import { fileIcon } from '@progress/kendo-svg-icons';
import { firstValueFrom, Observable } from 'rxjs';
import { HierarchyDataSource } from '../data-sources/hierarchy-data-source';
import { TreeComponent } from './tree.component';
import { formatTreeLoadMoreText, TreePagingItem } from './tree-paging-item';

describe('TreeViewComponent', () => {
  let component: TreeComponent;
  let fixture: ComponentFixture<TreeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TreeComponent],
      providers: [provideNoopAnimations()]
    })
      .compileComponents();

    fixture = TestBed.createComponent(TreeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('keyboard selection', () => {
    function keydown(key: string, index: string | null): KeyboardEvent {
      const item = document.createElement('li');
      if (index !== null) {
        item.setAttribute('data-treeindex', index);
      }
      const leaf = document.createElement('span');
      item.appendChild(leaf);
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      Object.defineProperty(event, 'target', { value: leaf });
      return event;
    }

    function withLookup(): { id: string } {
      const dataItem = { id: 'node-1' };
      const tree = (component as unknown as { treeView: { itemLookup: (index: string) => unknown } }).treeView;
      vi.spyOn(tree, 'itemLookup').mockImplementation((index: string) =>
        index === '0_1' ? { item: { index, dataItem } } : undefined);
      return dataItem;
    }

    const press = (event: KeyboardEvent) =>
      (component as unknown as { onKeydown(e: KeyboardEvent): void }).onKeydown(event);

    it('opens the focused node with Enter, as a click does', () => {
      const dataItem = withLookup();
      const selected = vi.fn();
      component.nodeClick.subscribe(selected);

      const event = keydown('Enter', '0_1');
      press(event);

      expect(selected).toHaveBeenCalledWith(dataItem);
      expect(event.defaultPrevented).toBe(true);
    });

    it('opens the focused node with Space', () => {
      const dataItem = withLookup();
      const selected = vi.fn();
      component.nodeClick.subscribe(selected);

      press(keydown(' ', '0_1'));

      expect(selected).toHaveBeenCalledWith(dataItem);
    });

    it('ignores other keys and keys outside a node', () => {
      withLookup();
      const selected = vi.fn();
      component.nodeClick.subscribe(selected);

      press(keydown('ArrowDown', '0_1'));
      press(keydown('Enter', null));

      expect(selected).not.toHaveBeenCalled();
    });
  });

  describe('paging entries (AB#8909)', () => {
    const node = (id: string) => new TreeItemDataTyped(id, id, '', { id }, fileIcon);

    class PagedDataSource extends HierarchyDataSource {
      public readonly more = new TreePagingItem('more', 'loadMore', 'Load more (2 of 3)', 'cursor-2');
      public nextPage: () => Promise<TreeItemData[]> = () => Promise.resolve([node('c')]);
      public readonly fetchMoreSpy = vi.fn((_item: TreeItemData) => this.nextPage());

      public fetchRootNodes(): Promise<TreeItemData[]> {
        return Promise.resolve([node('a'), node('b'), this.more]);
      }

      public fetchChildren(): Promise<TreeItemData[]> {
        return Promise.resolve([]);
      }

      public override fetchMore(item: TreeItemData): Promise<TreeItemData[]> {
        return this.fetchMoreSpy(item);
      }
    }

    interface PagingApi {
      rootNodes: Observable<TreeItemData[]>;
      onNodeClick(e: unknown): void;
      onNodeSelect(e: unknown): void;
      activatePagingItem(item: TreePagingItem): Promise<void>;
      treeView: { itemLookup: (index: string) => unknown };
    }
    const api = () => component as unknown as PagingApi;
    const roots = () => firstValueFrom(api().rootNodes);

    let source: PagedDataSource;

    beforeEach(async () => {
      source = new PagedDataSource();
      component.dataSource = source;
      await component.refreshTree();
    });

    it('replaces the entry with the next page on click and never reports it as a node click', async () => {
      const clicked = vi.fn();
      component.nodeClick.subscribe(clicked);

      api().onNodeClick({ item: { dataItem: source.more } });
      await vi.waitFor(async () => expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'c']));

      expect(source.fetchMoreSpy).toHaveBeenCalledWith(source.more);
      expect(clicked).not.toHaveBeenCalled();
    });

    it('loads the next page with Enter on the focused entry', async () => {
      vi.spyOn(api().treeView, 'itemLookup').mockReturnValue({ item: { dataItem: source.more } });
      const clicked = vi.fn();
      component.nodeClick.subscribe(clicked);
      const item = document.createElement('li');
      item.setAttribute('data-treeindex', '2');
      const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      Object.defineProperty(event, 'target', { value: item });

      (component as unknown as { onKeydown(e: KeyboardEvent): void }).onKeydown(event);
      await vi.waitFor(async () => expect((await roots()).length).toBe(3));

      expect(source.fetchMoreSpy).toHaveBeenCalledTimes(1);
      expect(clicked).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);
    });

    it('does not select the entry and loads each page once while it is loading', async () => {
      const selected = vi.fn();
      component.nodeSelected.subscribe(selected);
      let release: (nodes: TreeItemData[]) => void = () => undefined;
      source.nextPage = () => new Promise((resolve) => (release = resolve));

      api().onNodeSelect({ dataItem: source.more });
      const first = api().activatePagingItem(source.more);
      const second = api().activatePagingItem(source.more);
      expect(source.more.loading).toBe(true);
      release([node('c')]);
      await Promise.all([first, second]);

      expect(selected).not.toHaveBeenCalled();
      expect(source.fetchMoreSpy).toHaveBeenCalledTimes(1);
      expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'c']);
    });

    it('puts the error entry of a failed page in place, and retrying it loads the page', async () => {
      const retry = new TreePagingItem('retry', 'error', 'Could not load the entries. Select to retry.', 'cursor-2');
      source.nextPage = () => Promise.resolve([retry]);

      await api().activatePagingItem(source.more);
      expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'retry']);

      source.nextPage = () => Promise.resolve([node('c')]);
      await api().activatePagingItem(retry);
      expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'c']);
    });

    it('keeps the entry when the data source throws', async () => {
      vi.spyOn(console, 'error').mockReturnValue(undefined);
      source.nextPage = () => Promise.reject(new Error('boom'));

      await api().activatePagingItem(source.more);

      expect(source.more.loading).toBe(false);
      expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'more']);
    });

    it('replaces a paging entry of an expanded child level with its next page (AB#9825)', async () => {
      const childMore = new TreePagingItem('child-more', 'loadMore', 'Load more (1 of 2)', 'child-cursor');
      source.fetchChildren = () => Promise.resolve([node('a1'), childMore]);
      source.nextPage = () => Promise.resolve([node('a2')]);
      const fetchChildren = (component as unknown as { fetchChildren(item: object): Observable<TreeItemData[]> }).fetchChildren;
      const emitted: string[][] = [];
      const subscription = fetchChildren(node('a')).subscribe(children => emitted.push(children.map(c => c.id)));
      await vi.waitFor(() => expect(emitted.length).toBe(1));

      await api().activatePagingItem(childMore);

      expect(source.fetchMoreSpy).toHaveBeenCalledWith(childMore);
      expect(emitted).toEqual([['a1', 'child-more'], ['a1', 'a2']]);
      expect((await roots()).map((n) => n.id)).toEqual(['a', 'b', 'more']);
      subscription.unsubscribe();
    });

    it('ignores a paging entry of a collapsed child level (AB#9825)', async () => {
      vi.spyOn(console, 'warn').mockReturnValue(undefined);
      const childMore = new TreePagingItem('child-more', 'loadMore', 'Load more (1 of 2)', 'child-cursor');
      source.fetchChildren = () => Promise.resolve([childMore]);
      const fetchChildren = (component as unknown as { fetchChildren(item: object): Observable<TreeItemData[]> }).fetchChildren;
      const loaded = vi.fn();
      const subscription = fetchChildren(node('a')).subscribe(loaded);
      await vi.waitFor(() => expect(loaded).toHaveBeenCalled());
      subscription.unsubscribe();

      await api().activatePagingItem(childMore);

      expect(source.fetchMoreSpy).not.toHaveBeenCalled();
    });

    it('formats the load-more text with the counts', () => {
      expect(formatTreeLoadMoreText('Load more ({loaded} of {total})', 100, 2500)).toBe('Load more (100 of 2500)');
      expect(source.more.expandable).toBe(false);
    });
  });
});
