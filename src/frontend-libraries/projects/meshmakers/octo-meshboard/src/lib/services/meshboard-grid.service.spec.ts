import { TestBed } from '@angular/core/testing';
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS, MAX_WIDGET_ROW, MeshBoardGridService } from './meshboard-grid.service';
import { AnyWidgetConfig } from '../models/meshboard.models';

/**
 * Creates a minimal mock widget config for testing grid operations.
 * Only includes the fields needed for grid calculations.
 */
function createMockWidget(id: string, col: number, row: number, colSpan: number, rowSpan: number): AnyWidgetConfig {
  return {
    id,
    col,
    row,
    colSpan,
    rowSpan,
    type: 'kpi',
    title: `Widget ${id}`,
    dataSource: { type: 'static' }
  } as AnyWidgetConfig;
}

describe('MeshBoardGridService', () => {
  let service: MeshBoardGridService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MeshBoardGridService]
    });
    service = TestBed.inject(MeshBoardGridService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getCells', () => {
    it('should return single cell for 1x1 widget', () => {
      const cells = service.getCells(1, 1, 1, 1);

      expect(cells.length).toBe(1);
      expect(cells[0]).toEqual({ col: 1, row: 1 });
    });

    it('should return correct cells for 2x2 widget', () => {
      const cells = service.getCells(1, 1, 2, 2);

      expect(cells.length).toBe(4);
      expect(cells).toContainEqual(expect.objectContaining({ col: 1, row: 1 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 2, row: 1 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 1, row: 2 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 2, row: 2 }));
    });

    it('should return correct cells for 3x1 widget (horizontal)', () => {
      const cells = service.getCells(2, 3, 3, 1);

      expect(cells.length).toBe(3);
      expect(cells).toContainEqual(expect.objectContaining({ col: 2, row: 3 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 3, row: 3 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 4, row: 3 }));
    });

    it('should return correct cells for 1x3 widget (vertical)', () => {
      const cells = service.getCells(5, 1, 1, 3);

      expect(cells.length).toBe(3);
      expect(cells).toContainEqual(expect.objectContaining({ col: 5, row: 1 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 5, row: 2 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 5, row: 3 }));
    });

    it('should handle large widget (4x3)', () => {
      const cells = service.getCells(1, 1, 4, 3);

      expect(cells.length).toBe(12);
    });

    it('should handle widget starting at non-origin position', () => {
      const cells = service.getCells(5, 10, 2, 2);

      expect(cells.length).toBe(4);
      expect(cells).toContainEqual(expect.objectContaining({ col: 5, row: 10 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 6, row: 10 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 5, row: 11 }));
      expect(cells).toContainEqual(expect.objectContaining({ col: 6, row: 11 }));
    });
  });

  describe('wouldCauseOverlap', () => {
    it('should return false for empty widget list', () => {
      const result = service.wouldCauseOverlap([], 'new', 1, 1, 2, 2);

      expect(result).toBe(false);
    });

    it('should return false when no overlap exists', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2) // occupies cols 1-2, rows 1-2
      ];

      // Place new widget at col 3 - no overlap
      const result = service.wouldCauseOverlap(widgets, 'new', 3, 1, 2, 2);

      expect(result).toBe(false);
    });

    it('should return true when widgets overlap', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2) // occupies cols 1-2, rows 1-2
      ];

      // Place new widget at col 2 - overlaps with w1
      const result = service.wouldCauseOverlap(widgets, 'new', 2, 1, 2, 2);

      expect(result).toBe(true);
    });

    it('should exclude the widget being moved from overlap check', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 4, 1, 2, 2)
      ];

      // Move w1 to its own position - should not overlap with itself
      const result = service.wouldCauseOverlap(widgets, 'w1', 1, 1, 2, 2);

      expect(result).toBe(false);
    });

    it('should detect partial overlap', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 3, 3) // occupies cols 1-3, rows 1-3
      ];

      // New widget at col 3, row 3 - overlaps at single cell (3,3)
      const result = service.wouldCauseOverlap(widgets, 'new', 3, 3, 2, 2);

      expect(result).toBe(true);
    });

    it('should return false for adjacent widgets', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2) // occupies cols 1-2, rows 1-2
      ];

      // Adjacent widgets should not overlap
      expect(service.wouldCauseOverlap(widgets, 'new', 3, 1, 1, 1)).toBe(false); // right
      expect(service.wouldCauseOverlap(widgets, 'new', 1, 3, 1, 1)).toBe(false); // below
    });

    it('should handle multiple existing widgets', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2), // cols 1-2, rows 1-2
        createMockWidget('w2', 4, 1, 2, 2), // cols 4-5, rows 1-2
        createMockWidget('w3', 1, 4, 3, 1) // cols 1-3, row 4
      ];

      // No overlap in gap
      expect(service.wouldCauseOverlap(widgets, 'new', 3, 1, 1, 2)).toBe(false);

      // Overlap with w1
      expect(service.wouldCauseOverlap(widgets, 'new', 2, 2, 1, 1)).toBe(true);

      // Overlap with w2
      expect(service.wouldCauseOverlap(widgets, 'new', 5, 1, 2, 1)).toBe(true);

      // Overlap with w3
      expect(service.wouldCauseOverlap(widgets, 'new', 2, 4, 1, 1)).toBe(true);
    });
  });

  describe('isOutOfBounds', () => {
    it('should return false when widget fits within grid', () => {
      expect(service.isOutOfBounds(1, 2, 6)).toBe(false); // cols 1-2 in 6-col grid
      expect(service.isOutOfBounds(5, 2, 6)).toBe(false); // cols 5-6 in 6-col grid
    });

    it('should return true when widget extends beyond grid', () => {
      expect(service.isOutOfBounds(6, 2, 6)).toBe(true); // cols 6-7 in 6-col grid
      expect(service.isOutOfBounds(5, 3, 6)).toBe(true); // cols 5-7 in 6-col grid
    });

    it('should handle edge case at boundary', () => {
      // Widget ending exactly at grid boundary
      expect(service.isOutOfBounds(5, 2, 6)).toBe(false); // cols 5-6 in 6-col grid (fits)
      expect(service.isOutOfBounds(6, 1, 6)).toBe(false); // col 6 in 6-col grid (fits)
    });

    it('should handle 1-column widget', () => {
      expect(service.isOutOfBounds(6, 1, 6)).toBe(false); // col 6 fits
      expect(service.isOutOfBounds(7, 1, 6)).toBe(true); // col 7 doesn't fit
    });
  });

  describe('findAvailablePosition', () => {
    it('should return (1,1) for empty grid', () => {
      const position = service.findAvailablePosition([], 2, 2, 6);

      expect(position).toEqual({ col: 1, row: 1 });
    });

    it('should find position after existing widget', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2) // occupies cols 1-2, rows 1-2
      ];

      const position = service.findAvailablePosition(widgets, 2, 2, 6);

      // Should find position at col 3 or below
      expect(position.col).toBeGreaterThanOrEqual(1);
      expect(position.row).toBeGreaterThanOrEqual(1);

      // Verify the position doesn't overlap
      const wouldOverlap = service.wouldCauseOverlap(widgets, 'new', position.col, position.row, 2, 2);
      expect(wouldOverlap).toBe(false);
    });

    it('should find position in gap between widgets', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2), // cols 1-2
        createMockWidget('w2', 5, 1, 2, 2) // cols 5-6
      ];

      // There's a gap at cols 3-4
      const position = service.findAvailablePosition(widgets, 2, 2, 6);

      expect(position).toEqual({ col: 3, row: 1 });
    });

    it('should go to next row when current row is full', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 3, 2), // cols 1-3
        createMockWidget('w2', 4, 1, 3, 2) // cols 4-6
      ];

      // Row 1 is full, should place on row 3 (after rowSpan of 2)
      const position = service.findAvailablePosition(widgets, 2, 2, 6);

      expect(position.row).toBeGreaterThanOrEqual(3);
    });

    it('should respect maxColumns constraint', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 4, 1) // cols 1-4
      ];

      // 3-column widget in 6-column grid with 4 cols occupied
      // Should go to next row since cols 5-7 would be out of bounds
      const position = service.findAvailablePosition(widgets, 3, 1, 6);

      // Position should be valid (not exceed maxColumns)
      expect(position.col + 2).toBeLessThanOrEqual(6); // col + colSpan - 1 <= maxColumns
    });

    it('should handle widget larger than available horizontal space', () => {
      // 4-column wide widget in 6-column grid
      const widgets = [
        createMockWidget('w1', 1, 1, 3, 1) // cols 1-3
      ];

      const position = service.findAvailablePosition(widgets, 4, 1, 6);

      // Only cols 4-6 are free in row 1, but widget needs 4 cols
      // Should go to row 2
      expect(position.row).toBeGreaterThanOrEqual(2);
    });
  });

  describe('resolveOverlaps', () => {
    it('should return empty array when no overlaps exist', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 4, 1, 2, 2)
      ];

      const moved = service.resolveOverlaps(widgets, 6);

      expect(moved.length).toBe(0);
    });

    it('should move overlapping widget to new position', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 2, 1, 2, 2) // overlaps with w1
      ];

      const moved = service.resolveOverlaps(widgets, 6);

      expect(moved.length).toBe(1);
      expect(moved[0].id).toBe('w2');

      // Verify w2 no longer overlaps with w1
      const stillOverlaps = service.wouldCauseOverlap([widgets[0]], 'w2', widgets[1].col, widgets[1].row, 2, 2);
      expect(stillOverlaps).toBe(false);
    });

    it('should handle multiple overlapping widgets', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 1, 1, 2, 2), // overlaps with w1
        createMockWidget('w3', 1, 1, 2, 2) // overlaps with w1 and w2
      ];

      const moved = service.resolveOverlaps(widgets, 6);

      // w2 and w3 should be moved
      expect(moved.length).toBe(2);

      // All widgets should have unique positions
      // Note: positions may not be unique strings if sizes differ, so check overlap
      for (let i = 0; i < widgets.length; i++) {
        for (let j = i + 1; j < widgets.length; j++) {
          const overlaps = service.wouldCauseOverlap([widgets[i]], widgets[j].id, widgets[j].col, widgets[j].row, widgets[j].colSpan, widgets[j].rowSpan);
          expect(overlaps).toBe(false);
        }
      }
    });

    it('should preserve first widget position (first-come wins)', () => {
      const widgets = [
        createMockWidget('w1', 3, 3, 2, 2),
        createMockWidget('w2', 3, 3, 2, 2) // overlaps
      ];

      const originalW1Position = { col: widgets[0].col, row: widgets[0].row };

      service.resolveOverlaps(widgets, 6);

      // w1 should keep its position
      expect(widgets[0].col).toBe(originalW1Position.col);
      expect(widgets[0].row).toBe(originalW1Position.row);
    });

    it('should mutate widgets array in place', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 1, 1, 2, 2)
      ];

      const originalW2 = widgets[1];

      service.resolveOverlaps(widgets, 6);

      // Same reference, updated values
      expect(widgets[1]).toBe(originalW2);
      expect(widgets[1].col !== 1 || widgets[1].row !== 1).toBe(true);
    });

    describe('when a saved board opens', () => {
      function positionOf(widgets: AnyWidgetConfig[], id: string): string {
        const widget = widgets.find(w => w.id === id)!;
        return `r${widget.row}/c${widget.col}`;
      }

      function sharedCells(widgets: AnyWidgetConfig[]): string[] {
        const owners = new Map<string, string>();
        const shared: string[] = [];
        for (const widget of widgets) {
          for (const cell of service.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan)) {
            const key = `r${cell.row}/c${cell.col}`;
            const owner = owners.get(key);
            if (owner) {
              shared.push(`${key}: ${owner} + ${widget.id}`);
            } else {
              owners.set(key, widget.id);
            }
          }
        }
        return shared;
      }

      it('a tile next to a stacked pair keeps its stored cell and only the later tile of the pair moves (criterion 1)', () => {
        const widgets = [
          createMockWidget('k1', 1, 1, 1, 1),
          createMockWidget('k2', 1, 1, 1, 1),
          createMockWidget('k3', 2, 1, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect(positionOf(widgets, 'k1')).toBe('r1/c1');
        expect(positionOf(widgets, 'k3')).toBe('r1/c2');
        expect(moved.map(w => w.id)).toEqual(['k2']);
        expect(['r1/c1', 'r1/c2']).not.toContain(positionOf(widgets, 'k2'));
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('tiles after a stacked pair are not pushed along the row (criterion 1)', () => {
        const widgets = [
          createMockWidget('k1', 1, 1, 1, 1),
          createMockWidget('k2', 1, 1, 1, 1),
          createMockWidget('k3', 2, 1, 1, 1),
          createMockWidget('k4', 3, 1, 1, 1),
          createMockWidget('k5', 4, 1, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect(moved.map(w => w.id)).toEqual(['k2']);
        expect([positionOf(widgets, 'k3'), positionOf(widgets, 'k4'), positionOf(widgets, 'k5')])
          .toEqual(['r1/c2', 'r1/c3', 'r1/c4']);
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a board without overlaps keeps every tile where it was stored (criterion 2)', () => {
        const widgets = [
          createMockWidget('a', 1, 1, 2, 2),
          createMockWidget('b', 3, 1, 1, 1),
          createMockWidget('c', 3, 2, 1, 1),
          createMockWidget('d', 1, 3, 4, 1)
        ];
        const stored = widgets.map(w => ({ ...w }));

        const moved = service.resolveOverlaps(widgets, 4);

        expect(moved).toEqual([]);
        expect(widgets).toEqual(stored);
      });

      it('a 2x2 tile stored over a 1x1 tile ends up with no shared cell (criterion 3)', () => {
        const widgets = [
          createMockWidget('small', 2, 2, 1, 1),
          createMockWidget('big', 1, 1, 2, 2),
          createMockWidget('right', 3, 1, 1, 1)
        ];

        service.resolveOverlaps(widgets, 4);

        expect(positionOf(widgets, 'small')).toBe('r2/c2');
        expect(positionOf(widgets, 'right')).toBe('r1/c3');
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('two stacked pairs move to two different free cells and the untouched tiles keep theirs (criterion 3)', () => {
        const widgets = [
          createMockWidget('a1', 1, 1, 1, 1),
          createMockWidget('a2', 1, 1, 1, 1),
          createMockWidget('b1', 2, 1, 1, 1),
          createMockWidget('b2', 2, 1, 1, 1),
          createMockWidget('t', 3, 1, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 4);

        expect(moved.map(w => w.id).sort()).toEqual(['a2', 'b2']);
        expect([positionOf(widgets, 'a1'), positionOf(widgets, 'b1'), positionOf(widgets, 't')])
          .toEqual(['r1/c1', 'r1/c2', 'r1/c3']);
        const untouchedCells = ['r1/c1', 'r1/c2', 'r1/c3'];
        expect(untouchedCells).not.toContain(positionOf(widgets, 'a2'));
        expect(untouchedCells).not.toContain(positionOf(widgets, 'b2'));
        expect(positionOf(widgets, 'a2')).not.toBe(positionOf(widgets, 'b2'));
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a 1x1 tile stored inside a 2x2 tile ends up with no shared cell (criterion 3)', () => {
        const widgets = [
          createMockWidget('big', 1, 1, 2, 2),
          createMockWidget('small', 2, 1, 1, 1),
          createMockWidget('next', 3, 1, 1, 1)
        ];

        service.resolveOverlaps(widgets, 4);

        expect(positionOf(widgets, 'big')).toBe('r1/c1');
        expect(positionOf(widgets, 'next')).toBe('r1/c3');
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('two stacked tiles with the same id end up with no shared cell (criterion 3, abuse case)', () => {
        const widgets = [
          createMockWidget('dup', 1, 1, 1, 1),
          createMockWidget('dup', 1, 1, 1, 1),
          createMockWidget('next', 2, 1, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 4);

        expect(moved).toEqual([widgets[1]]);
        expect(`r${widgets[0].row}/c${widgets[0].col}`).toBe('r1/c1');
        expect(positionOf(widgets, 'next')).toBe('r1/c2');
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile stored wider than the grid is narrowed to the grid and shares no cell (abuse case)', () => {
        const widgets = [
          createMockWidget('left', 1, 1, 1, 1),
          createMockWidget('wide', 2, 2, 50, 1)
        ];

        service.resolveOverlaps(widgets, 6);

        const wide = widgets[1];
        expect(wide.colSpan).toBeLessThanOrEqual(6);
        expect(wide.col).toBeGreaterThanOrEqual(1);
        expect(wide.col + wide.colSpan - 1).toBeLessThanOrEqual(6);
        expect(positionOf(widgets, 'left')).toBe('r1/c1');
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile stored with a huge row span and negative values loads bounded and shares no cell (abuse case)', () => {
        const widgets = [
          createMockWidget('top', 1, 1, 1, 1),
          createMockWidget('tall', 1, -5, 0, 1_000_000)
        ];

        service.resolveOverlaps(widgets, 6);

        const tall = widgets[1];
        expect(tall.rowSpan).toBeGreaterThanOrEqual(1);
        expect(tall.rowSpan).toBeLessThanOrEqual(MAX_GRID_ROWS);
        expect(tall.colSpan).toBeGreaterThanOrEqual(1);
        expect(tall.row).toBeGreaterThanOrEqual(1);
        expect(positionOf(widgets, 'top')).toBe('r1/c1');
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a board stored with an oversized or missing column count loads inside the grid and shares no cell (abuse case)', () => {
        for (const columns of [1000, Number.NaN]) {
          const widgets = [
            createMockWidget('first', 1, 1, 1000, 1),
            createMockWidget('second', 1, 1, 1, 1)
          ];

          service.resolveOverlaps(widgets, columns);

          for (const widget of widgets) {
            expect(widget.colSpan).toBeGreaterThanOrEqual(1);
            expect(widget.col).toBeGreaterThanOrEqual(1);
            expect(widget.col + widget.colSpan - 1).toBeLessThanOrEqual(MAX_GRID_COLUMNS);
          }
          expect(sharedCells(widgets)).toEqual([]);
        }
      });

      it('a board without overlaps keeps a tile stored below the search rows where it was (criterion 2)', () => {
        const widgets = [
          createMockWidget('top', 1, 1, 1, 1),
          createMockWidget('deep', 1, 150, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect(moved).toEqual([]);
        expect(positionOf(widgets, 'deep')).toBe('r150/c1');
      });

      it('a tile stored at a row beyond what a number can count up from loads bounded and shares no cell (abuse case)', () => {
        const widgets = [
          createMockWidget('top', 1, 1, 1, 1),
          createMockWidget('far', 1, 1e20, 1, 3)
        ];

        service.resolveOverlaps(widgets, 6);

        expect(widgets[1].row).toBeLessThanOrEqual(MAX_WIDGET_ROW);
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile the fewer columns push inward moves instead of a tile that overlapped nothing', () => {
        const widgets = [
          createMockWidget('x', 5, 1, 2, 1),
          createMockWidget('y', 3, 1, 2, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 4);

        expect(positionOf(widgets, 'y')).toBe('r1/c3');
        expect(moved.map(w => w.id)).toEqual(['x']);
        expect(widgets[0].col + widgets[0].colSpan - 1).toBeLessThanOrEqual(4);
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile the fewer columns push inward keeps its new cell when it is free and is listed as moved', () => {
        const widgets = [
          createMockWidget('left', 1, 1, 1, 1),
          createMockWidget('x', 5, 1, 2, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 4);

        expect(positionOf(widgets, 'x')).toBe('r1/c3');
        expect(moved.map(w => w.id)).toEqual(['x']);
        expect(positionOf(widgets, 'left')).toBe('r1/c1');
      });

      it('a board saved with 12 columns and opened with 6 keeps the tiles that fit and moves the clamped ones', () => {
        const widgets = [
          createMockWidget('a', 1, 1, 3, 1),
          createMockWidget('c', 7, 1, 3, 1),
          createMockWidget('b', 4, 1, 3, 1),
          createMockWidget('d', 10, 1, 3, 1),
          createMockWidget('e', 1, 2, 6, 1),
          createMockWidget('f', 5, 3, 8, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect([positionOf(widgets, 'a'), positionOf(widgets, 'b'), positionOf(widgets, 'e')])
          .toEqual(['r1/c1', 'r1/c4', 'r2/c1']);
        expect(moved.map(w => w.id)).toEqual(['c', 'd', 'f']);
        for (const widget of widgets) {
          expect(widget.col).toBeGreaterThanOrEqual(1);
          expect(widget.col + widget.colSpan - 1).toBeLessThanOrEqual(6);
        }
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile whose row is bounded moves instead of the tile that holds the bounded row', () => {
        const widgets = [
          createMockWidget('far', 1, 2 * MAX_WIDGET_ROW, 1, 1),
          createMockWidget('deep', 1, MAX_WIDGET_ROW, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect(positionOf(widgets, 'deep')).toBe(`r${MAX_WIDGET_ROW}/c1`);
        expect(moved.map(w => w.id)).toEqual(['far']);
        expect(sharedCells(widgets)).toEqual([]);
      });

      it('a tile whose row span is only shortened keeps its position and is not listed as moved', () => {
        const widgets = [
          createMockWidget('tall', 1, 1, 1, 500),
          createMockWidget('next', 2, 1, 1, 1)
        ];

        const moved = service.resolveOverlaps(widgets, 6);

        expect(moved).toEqual([]);
        expect(positionOf(widgets, 'tall')).toBe('r1/c1');
        expect(widgets[0].rowSpan).toBe(MAX_GRID_ROWS);
        expect(positionOf(widgets, 'next')).toBe('r1/c2');
      });
    });
  });

  describe('resolveOverlapsAround', () => {
    const cellsOf = (widgets: AnyWidgetConfig[]): string[] => widgets.map(w => `${w.id}@${w.row}/${w.col}`);

    function noTwoShareACell(widgets: AnyWidgetConfig[]): boolean {
      return widgets.every(w => !service.wouldCauseOverlap(widgets, w.id, w.col, w.row, w.colSpan, w.rowSpan));
    }

    it('keeps the dropped widget on the occupied cell and moves the occupant to a free cell', () => {
      const widgets = [
        createMockWidget('a', 1, 1, 1, 1),
        createMockWidget('b', 2, 1, 1, 1),
        createMockWidget('dropped', 2, 1, 1, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 4);

      expect(result.find(w => w.id === 'dropped')).toMatchObject({ col: 2, row: 1 });
      expect(result.find(w => w.id === 'b')).not.toMatchObject({ col: 2, row: 1 });
      expect(noTwoShareACell(result)).toBe(true);
    });

    it('keeps a widget dropped past the last column its span fits on the brought-in cell and moves the widget there', () => {
      const widgets = [
        createMockWidget('t', 3, 1, 1, 1),
        createMockWidget('dropped', 4, 1, 2, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 4);

      expect(result.find(w => w.id === 'dropped')).toMatchObject({ col: 3, row: 1, colSpan: 2 });
      expect(result.find(w => w.id === 't')).not.toMatchObject({ col: 3, row: 1 });
      expect(noTwoShareACell(result)).toBe(true);
    });

    it('leaves widgets the dropped widget does not overlap where they are, also when the occupant needs a free cell', () => {
      const widgets = [
        createMockWidget('occupant', 1, 1, 1, 1),
        createMockWidget('c', 2, 1, 1, 1),
        createMockWidget('d', 2, 2, 1, 1),
        createMockWidget('dropped', 1, 1, 1, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 3);

      expect(cellsOf(result.filter(w => w.id === 'c' || w.id === 'd'))).toEqual(['c@1/2', 'd@2/2']);
      expect(noTwoShareACell(result)).toBe(true);
    });

    it('AC2: a widget that overlaps nothing stays, also when two other widgets already lay on top of each other', () => {
      const widgets = [
        createMockWidget('a', 1, 1, 1, 1),
        createMockWidget('b', 1, 1, 1, 1),
        createMockWidget('c', 2, 1, 1, 1),
        createMockWidget('dropped', 4, 1, 1, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 4);

      expect(cellsOf(result.filter(w => w.id !== 'b'))).toEqual(['a@1/1', 'c@1/2', 'dropped@1/4']);
      expect(noTwoShareACell(result)).toBe(true);
    });

    it('moves every widget a wide dropped widget covers', () => {
      const widgets = [
        createMockWidget('x', 1, 1, 1, 1),
        createMockWidget('y', 2, 1, 1, 1),
        createMockWidget('dropped', 1, 1, 2, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 4);

      expect(result.find(w => w.id === 'dropped')).toMatchObject({ col: 1, row: 1 });
      expect(noTwoShareACell(result)).toBe(true);
    });

    it('returns copies in the original order and does not change the input', () => {
      const widgets = [
        createMockWidget('b', 2, 1, 1, 1),
        createMockWidget('dropped', 2, 1, 1, 1)
      ];

      const result = service.resolveOverlapsAround(widgets, 'dropped', 4);

      expect(result.map(w => w.id)).toEqual(['b', 'dropped']);
      expect(cellsOf(widgets)).toEqual(['b@1/2', 'dropped@1/2']);
      expect(result[0]).not.toBe(widgets[0]);
    });

    it('changes nothing when nothing overlaps or the widget is unknown', () => {
      const widgets = [createMockWidget('a', 1, 1, 1, 1), createMockWidget('b', 2, 1, 1, 1)];

      expect(cellsOf(service.resolveOverlapsAround(widgets, 'a', 4))).toEqual(['a@1/1', 'b@1/2']);
      expect(cellsOf(service.resolveOverlapsAround(widgets, 'missing', 4))).toEqual(['a@1/1', 'b@1/2']);
    });
  });

  describe('getWidgetsOutOfBounds', () => {
    it('should return empty array when all widgets fit', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2),
        createMockWidget('w2', 4, 1, 2, 2)
      ];

      const outOfBounds = service.getWidgetsOutOfBounds(widgets, 6);

      expect(outOfBounds.length).toBe(0);
    });

    it('should return widgets that exceed new column limit', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2), // cols 1-2, fits in 4
        createMockWidget('w2', 4, 1, 2, 2), // cols 4-5, exceeds 4
        createMockWidget('w3', 5, 1, 2, 2) // cols 5-6, exceeds 4
      ];

      const outOfBounds = service.getWidgetsOutOfBounds(widgets, 4);

      expect(outOfBounds.length).toBe(2);
      expect(outOfBounds.map(w => w.id)).toContain('w2');
      expect(outOfBounds.map(w => w.id)).toContain('w3');
    });

    it('should handle widget at exact boundary', () => {
      const widgets = [
        createMockWidget('w1', 3, 1, 2, 2) // cols 3-4
      ];

      // Widget ends at col 4, reducing to 4 cols should be fine
      expect(service.getWidgetsOutOfBounds(widgets, 4).length).toBe(0);

      // Reducing to 3 cols means col 4 is out
      expect(service.getWidgetsOutOfBounds(widgets, 3).length).toBe(1);
    });

    it('should handle empty widget list', () => {
      const outOfBounds = service.getWidgetsOutOfBounds([], 4);

      expect(outOfBounds.length).toBe(0);
    });
  });

  describe('getMaxRow', () => {
    it('should return 0 for empty widget list', () => {
      const maxRow = service.getMaxRow([]);

      expect(maxRow).toBe(0);
    });

    it('should return correct max row for single widget', () => {
      const widgets = [
        createMockWidget('w1', 1, 3, 2, 2) // rows 3-4
      ];

      const maxRow = service.getMaxRow(widgets);

      expect(maxRow).toBe(4);
    });

    it('should return correct max row for multiple widgets', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 2, 2), // rows 1-2
        createMockWidget('w2', 1, 5, 2, 3), // rows 5-7
        createMockWidget('w3', 4, 3, 2, 2) // rows 3-4
      ];

      const maxRow = service.getMaxRow(widgets);

      expect(maxRow).toBe(7);
    });

    it('should handle widgets at row 1', () => {
      const widgets = [
        createMockWidget('w1', 1, 1, 3, 1) // row 1 only
      ];

      const maxRow = service.getMaxRow(widgets);

      expect(maxRow).toBe(1);
    });
  });

  describe('integration scenarios', () => {
    it('should correctly handle dashboard layout scenario', () => {
      // Simulate typical dashboard with various widget sizes
      const widgets: AnyWidgetConfig[] = [
        createMockWidget('kpi1', 1, 1, 2, 1), // small KPI
        createMockWidget('kpi2', 3, 1, 2, 1), // small KPI
        createMockWidget('chart', 5, 1, 2, 2), // chart
        createMockWidget('table', 1, 2, 4, 3), // large table
      ];

      const maxColumns = 6;

      // All widgets should not overlap
      for (let i = 0; i < widgets.length; i++) {
        const w = widgets[i];
        const others = widgets.filter((_, idx) => idx !== i);
        const overlaps = service.wouldCauseOverlap(others, w.id, w.col, w.row, w.colSpan, w.rowSpan);
        expect(overlaps, `Widget ${w.id} should not overlap`).toBe(false);
      }

      // Find position for new widget
      const newPos = service.findAvailablePosition(widgets, 2, 2, maxColumns);
      expect(newPos).toBeTruthy();

      // Verify max row calculation
      const maxRow = service.getMaxRow(widgets);
      expect(maxRow).toBe(4); // table extends from row 2 to row 4
    });

    it('should handle column reduction scenario', () => {
      // Widgets laid out for 6 columns
      const widgets: AnyWidgetConfig[] = [
        createMockWidget('w1', 1, 1, 3, 2),
        createMockWidget('w2', 4, 1, 3, 2), // cols 4-6
      ];

      // Reduce to 4 columns - w2 is out of bounds
      const outOfBounds = service.getWidgetsOutOfBounds(widgets, 4);
      expect(outOfBounds.length).toBe(1);
      expect(outOfBounds[0].id).toBe('w2');

      // Move the out-of-bounds widget by hand to the first free position of the narrower grid
      // (resolveOverlaps would bring it into the grid as well, at the next load)
      const outOfBoundsWidget = outOfBounds[0];
      const newPos = service.findAvailablePosition(widgets.filter(w => w.id !== outOfBoundsWidget.id), outOfBoundsWidget.colSpan, outOfBoundsWidget.rowSpan, 4 // new maxColumns
      );
      outOfBoundsWidget.col = newPos.col;
      outOfBoundsWidget.row = newPos.row;

      // Now all should fit within 4 columns
      const stillOutOfBounds = service.getWidgetsOutOfBounds(widgets, 4);
      expect(stillOutOfBounds.length).toBe(0);

      // And no overlaps
      const w1 = widgets[0];
      const w2 = widgets[1];
      const overlaps = service.wouldCauseOverlap([w1], w2.id, w2.col, w2.row, w2.colSpan, w2.rowSpan);
      expect(overlaps).toBe(false);
    });
  });
});
