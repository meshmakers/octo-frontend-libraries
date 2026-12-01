import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { TreeComponent } from './tree.component';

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
});
