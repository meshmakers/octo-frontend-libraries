import { Component, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DialogService, WindowService } from '@progress/kendo-angular-dialog';
import { TileLayoutComponent } from '@progress/kendo-angular-layout';
import { WindowStateService } from '@meshmakers/shared-ui';
import { MeshBoardViewComponent } from './meshboard-view.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { EditModeStateService } from '../../services/edit-mode-state.service';
import { WidgetFactoryService } from '../../services/widget-factory.service';
import { WidgetRegistryService } from '../../services/widget-registry.service';
import { MeshBoardDataService } from '../../services/meshboard-data.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { AnyWidgetConfig, MeshBoardConfig } from '../../models/meshboard.models';

@Component({
  standalone: true,
  imports: [MeshBoardViewComponent],
  template: '<mm-meshboard-view></mm-meshboard-view>'
})
class HostComponent {}

interface KendoDragging {
  handlePress(event: Event): void;
  handleDrag(event: Event): void;
  handleRelease(event: Event): void;
  currentColStart?: string;
  currentRowStart?: string;
  readonly order?: number;
  readonly draggedItem?: { elem: { nativeElement: HTMLElement } };
}

/**
 * Drags tiles through Kendo's own press / drag / release handling, so Kendo picks the grabbed tile by its
 * `order` and renumbers the `order` of the tiles after every drop, as it does in the browser.
 */
describe('MeshBoardViewComponent — dragging tiles in edit mode', () => {
  function kpi(id: string, row: number, col: number): AnyWidgetConfig {
    return {
      id, type: 'kpi', title: id, col, row, colSpan: 1, rowSpan: 1, valueAttribute: '', queryMode: 'simpleCount',
      dataSource: { type: 'static' }
    } as AnyWidgetConfig;
  }

  const board = (): AnyWidgetConfig[] => [
    kpi('A', 1, 1),
    kpi('B', 1, 2),
    kpi('C', 1, 3),
    kpi('D', 2, 1),
    kpi('E', 2, 2)
  ];

  let config: WritableSignal<MeshBoardConfig>;
  let isEditMode: WritableSignal<boolean>;
  let fixture: ComponentFixture<HostComponent>;

  async function render(widgets: AnyWidgetConfig[], editMode = true): Promise<void> {
    config = signal({ name: 'Board', columns: 4, rowHeight: 200, gap: 16, widgets, autoRefreshSeconds: 0 } as MeshBoardConfig);
    isEditMode = signal(editMode);
    const stateService = {
      meshBoardConfig: config,
      isLoading: signal(false),
      isModelAvailable: signal(true),
      hiddenForViewer: signal(new Set<string>()),
      widgetContentHeights: signal(new Map<string, number>()),
      persistedMeshBoardId: signal<string | null>(null),
      variableResolutionErrors: signal([]),
      failedEntitySelectorScopeIds: signal<string[]>([]),
      needsPickEntitySelectorIds: signal<string[]>([]),
      pickerScopes: signal({}),
      timeZoneMode: signal('local'),
      isTimeFilterEnabled: () => false,
      getTimeFilterConfig: () => undefined,
      getEntitySelectors: () => [],
      getConfig: () => config(),
      resolveShiftedPeriod: () => null,
      updateWidget: (id: string, update: (w: AnyWidgetConfig) => AnyWidgetConfig) =>
        config.update(c => ({ ...c, widgets: c.widgets.map(w => (w.id === id ? update(w) : w)) })),
      updateConfig: (update: (c: MeshBoardConfig) => MeshBoardConfig) => config.update(update),
      switchToMeshBoardByWellKnownName: vi.fn().mockResolvedValue([]),
      loadInitialMeshBoard: vi.fn().mockResolvedValue([])
    };
    const route = {
      snapshot: {
        data: { meshBoardWellKnownName: 'board', meshBoardReadonly: true },
        paramMap: convertToParamMap({}),
        queryParamMap: convertToParamMap({})
      },
      parent: null,
      root: { firstChild: null }
    };
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: MeshBoardStateService, useValue: stateService },
        { provide: MeshBoardVariableService, useValue: {} },
        {
          provide: EditModeStateService,
          useValue: { isEditMode, isSaving: signal(false), reset: vi.fn(), enterEditMode: vi.fn(), hasUnsavedChanges: () => false }
        },
        { provide: WidgetFactoryService, useValue: {} },
        { provide: WidgetRegistryService, useValue: { getWidgetComponent: () => null, getRegistration: () => undefined } },
        { provide: MeshBoardDataService, useValue: {} },
        MeshBoardGridService,
        { provide: DialogService, useValue: {} },
        { provide: WindowService, useValue: {} },
        { provide: WindowStateService, useValue: {} }
      ]
    });
    fixture = TestBed.createComponent(HostComponent);
    await settle();
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function tileOf(id: string): HTMLElement {
    const tile = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('kendo-tilelayout-item'))
      .find(el => el.querySelector('.widget-title')?.textContent?.trim() === id);
    if (!tile) throw new Error(`No tile for ${id}`);
    return tile;
  }

  function kendoDragging(): KendoDragging {
    const tileLayout = fixture.debugElement.query(By.directive(TileLayoutComponent)).componentInstance;
    return (tileLayout as unknown as { draggingService: KendoDragging }).draggingService;
  }

  function pointer(target: HTMLElement): Event {
    const event = new MouseEvent('pointerdown', { clientX: 0, clientY: 0 });
    Object.defineProperty(event, 'target', { value: target });
    return event;
  }

  /** Grabs the tile by its header, moves the pointer over `overId` (if given) and drops it on the cell (row, col). */
  async function drag(id: string, row: number, col: number, overId?: string): Promise<void> {
    const dragging = kendoDragging();
    const header = tileOf(id).querySelector<HTMLElement>('.k-tilelayout-item-header')!;
    dragging.handlePress(pointer(header));
    expect(dragging.draggedItem?.elem.nativeElement).toBe(tileOf(id));
    if (overId) {
      const over = tileOf(overId);
      Object.defineProperty(document, 'elementsFromPoint', { configurable: true, value: () => [over] });
      dragging.handleDrag(pointer(over));
      expect(String(dragging.order)).toBe(over.style.order);
    }
    dragging.currentColStart = String(col);
    dragging.currentRowStart = String(row);
    dragging.handleRelease(pointer(header));
    await settle();
  }

  function stored(id: string): string {
    const widget = config().widgets.find(w => w.id === id)!;
    return `${widget.row}/${widget.col}`;
  }

  function shown(id: string): string {
    const tile = tileOf(id);
    return `${tile.style.gridRowStart}/${tile.style.gridColumnStart}`;
  }

  afterEach(() => {
    delete (document as { elementsFromPoint?: unknown }).elementsFromPoint;
    TestBed.resetTestingModule();
  });

  it('two consecutive reorders: the second moves the tile that was grabbed, not the one at its old index', async () => {
    await render(board());

    await drag('A', 3, 1, 'C');
    await drag('B', 3, 2, 'E');

    expect(stored('A')).toBe('3/1');
    expect(stored('B')).toBe('3/2');
    expect(['C', 'D', 'E'].map(stored)).toEqual(['1/3', '2/1', '2/2']);
  });

  it('several consecutive drags in one edit session: each drag moves exactly the grabbed tile', async () => {
    await render(board());
    const expected: Record<string, string> = { A: '1/1', B: '1/2', C: '1/3', D: '2/1', E: '2/2' };

    const drags: [string, number, number, string][] = [
      ['E', 3, 4, 'A'],
      ['A', 3, 1, 'D'],
      ['C', 4, 2, 'B'],
      ['D', 1, 4, 'E'],
      ['B', 4, 4, 'C']
    ];
    for (const [id, row, col, overId] of drags) {
      await drag(id, row, col, overId);
      expected[id] = `${row}/${col}`;
      expect(Object.keys(expected).map(stored)).toEqual(Object.values(expected));
      expect(Object.keys(expected).map(shown)).toEqual(Object.values(expected));
    }
  });

  it('a tile dropped on an occupied cell of row 1 does not overlap the tile that was there', async () => {
    await render(board());

    await drag('D', 1, 2, 'B');

    expect(stored('D')).toBe('1/2');
    const cells = config().widgets.map(w => `${w.row}/${w.col}`);
    expect(new Set(cells).size).toBe(cells.length);
    expect(config().widgets.map(w => shown(w.id))).toEqual(cells);
  });

  it('a tile dropped on an occupied cell can be moved back without dragging the other tile along', async () => {
    await render(board());

    await drag('D', 1, 2, 'B');
    const displaced = stored('B');
    await drag('D', 2, 1, 'B');

    expect(stored('D')).toBe('2/1');
    expect(stored('B')).not.toBe('2/1');
    expect(stored('B')).toBe(displaced);
    const cells = config().widgets.map(w => `${w.row}/${w.col}`);
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('a 2x2 tile dropped below the last row onto part of another 2x2 tile never overlaps it, and the stored positions are the ones shown', async () => {
    const wide = (id: string, row: number, col: number): AnyWidgetConfig => ({ ...kpi(id, row, col), colSpan: 2, rowSpan: 2 });
    await render([kpi('A', 1, 1), kpi('B', 1, 2), wide('M1', 1, 3), wide('M2', 3, 1)]);

    await drag('M2', 1.2854167796, 2, 'M1');

    const widgets = config().widgets;
    for (const w of widgets) {
      expect(Number.isInteger(w.row) && Number.isInteger(w.col)).toBe(true);
    }
    const cells = widgets.flatMap(w =>
      Array.from({ length: w.rowSpan * w.colSpan }, (_, i) => `${w.row + Math.floor(i / w.colSpan)}/${w.col + (i % w.colSpan)}`));
    expect(new Set(cells).size).toBe(cells.length);
    expect(widgets.map(w => shown(w.id))).toEqual(widgets.map(w => `${w.row}/${w.col}`));

    const saved = widgets.map(w => ({ ...w }));
    expect(new MeshBoardGridService().resolveOverlaps(saved.map(w => ({ ...w })), 4)).toEqual([]);
  });

  it('AC2/AC3: a tile dropped between two row lines within its own row stays on a whole row, shown where it is stored, also after a reload', async () => {
    await render(board());

    await drag('D', 1.4, 4, 'C');

    const widgets = config().widgets;
    for (const w of widgets) {
      expect(Number.isInteger(w.row) && Number.isInteger(w.col)).toBe(true);
    }
    expect(stored('D')).toBe('2/4');
    const cells = widgets.map(w => `${w.row}/${w.col}`);
    expect(new Set(cells).size).toBe(cells.length);
    expect(widgets.map(w => shown(w.id))).toEqual(cells);

    const saved = widgets.map(w => ({ ...w }));
    TestBed.resetTestingModule();
    await render(saved, false);
    expect(saved.map(w => shown(w.id))).toEqual(cells);
  });

  it('after several drags the stored positions are the ones shown, and a reload of the saved board shows every tile where it was', async () => {
    await render(board());
    await drag('A', 3, 1, 'C');
    await drag('B', 1, 3, 'C');
    await drag('E', 1, 1, 'D');
    const before = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(id => [id, shown(id)]));
    const saved = config().widgets.map(w => ({ ...w }));

    expect(Object.fromEntries(saved.map(w => [w.id, `${w.row}/${w.col}`]))).toEqual(before);
    expect(new MeshBoardGridService().resolveOverlaps(saved.map(w => ({ ...w })), 4)).toEqual([]);

    TestBed.resetTestingModule();
    await render(saved, false);
    expect(Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(id => [id, shown(id)]))).toEqual(before);
  });
});
