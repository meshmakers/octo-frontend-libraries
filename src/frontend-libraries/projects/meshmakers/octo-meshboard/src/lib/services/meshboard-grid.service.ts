import { Injectable } from '@angular/core';
import { AnyWidgetConfig } from '../models/meshboard.models';

export interface GridCell {
  col: number;
  row: number;
}

export interface GridPosition {
  col: number;
  row: number;
}

/**
 * Whole grid line (1-based) for a column or row reported by the Kendo TileLayout. Kendo caps the row of a drop below
 * the last rendered row at the layout height divided by the row height, which is a fraction; the next whole row is
 * where the tile goes.
 */
export function toGridLine(value: number): number {
  return Math.max(1, Math.ceil(value));
}

/**
 * Highest row the position search looks at, and the upper bound for the row span of a stored widget.
 */
export const MAX_GRID_ROWS = 100;

/**
 * Most columns a board can have, as the MeshBoard settings allow.
 */
export const MAX_GRID_COLUMNS = 12;

/**
 * Highest row a stored widget may start in. Far beyond any real board, and far below the integers a double can still
 * count up from.
 */
export const MAX_WIDGET_ROW = 1_000_000;

/**
 * Whole grid line from 1 to `highest` for a stored column, row or span. The lower bound is always 1, also when
 * `highest` is below 1. A value that is no finite number (NaN, Infinity, a missing value) becomes 1.
 */
function clampToGridLine(value: number, highest: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  const wholeLine = Math.round(value);
  const upperBound = Math.max(1, highest);
  const atLeastOne = Math.max(1, wholeLine);
  return Math.min(atLeastOne, upperBound);
}

/**
 * Service for MeshBoard grid layout calculations and collision detection.
 * Handles widget positioning, overlap detection, and finding available positions.
 */
@Injectable({
  providedIn: 'root'
})
export class MeshBoardGridService {

  /**
   * Returns all grid cells occupied by a widget at the given position/size.
   */
  getCells(col: number, row: number, colSpan: number, rowSpan: number): GridCell[] {
    const cells: GridCell[] = [];
    for (let c = col; c < col + colSpan; c++) {
      for (let r = row; r < row + rowSpan; r++) {
        cells.push({ col: c, row: r });
      }
    }
    return cells;
  }

  /**
   * Checks if placing a widget at the given position/size would overlap with any other widget.
   * Uses the model (not DOM) for accurate, predictable collision detection.
   */
  wouldCauseOverlap(
    widgets: AnyWidgetConfig[],
    widgetId: string,
    col: number,
    row: number,
    colSpan: number,
    rowSpan: number
  ): boolean {
    const widgetCells = this.getCells(col, row, colSpan, rowSpan);

    for (const other of widgets) {
      if (other.id === widgetId || other.zone === 'banner') continue;

      const otherCells = this.getCells(other.col, other.row, other.colSpan, other.rowSpan);

      for (const cell of widgetCells) {
        if (otherCells.some(c => c.col === cell.col && c.row === cell.row)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Checks if a widget would extend beyond the grid boundaries.
   */
  isOutOfBounds(col: number, colSpan: number, maxColumns: number): boolean {
    return col + colSpan - 1 > maxColumns;
  }

  /**
   * Finds an available position for a widget of the given size.
   */
  findAvailablePosition(
    widgets: AnyWidgetConfig[],
    colSpan: number,
    rowSpan: number,
    maxColumns: number
  ): GridPosition {
    const occupiedCells = this.getOccupiedCells(widgets);

    // Search row by row, column by column
    for (let row = 1; row <= MAX_GRID_ROWS; row++) {
      for (let col = 1; col <= maxColumns - colSpan + 1; col++) {
        const cells = this.getCells(col, row, colSpan, rowSpan);
        const fits = cells.every(c => c.col <= maxColumns && !occupiedCells.has(`${c.row},${c.col}`));

        if (fits) {
          return { col, row };
        }
      }
    }

    // Fallback: place at the bottom
    const maxRow = Math.max(...widgets.map(w => w.row + w.rowSpan), 1);
    return { col: 1, row: maxRow };
  }

  /**
   * Resolves overlapping widgets by moving them to non-overlapping positions.
   * Of widgets on top of each other the later one in the array moves; every widget that overlaps no earlier
   * staying widget keeps its position, and the moving widgets only take cells no staying widget holds.
   * Before that, every widget is brought into the grid: the column count to 1..MAX_GRID_COLUMNS, the column span to
   * 1..columns, the row span to 1..MAX_GRID_ROWS, the row to 1..MAX_WIDGET_ROW, the column so that the widget ends inside
   * the grid.
   * A widget whose column, column span or row this changed (a board opened with fewer columns than it was saved with,
   * or an impossible stored value) moves too, so it never pushes away a widget that overlapped nothing: it takes its
   * changed position when no staying widget holds those cells, else the first free position. A widget whose row span
   * only shrinks keeps its position, because it takes no cell it did not hold before.
   * Banner-zone widgets are rendered outside the grid and take no part.
   * Modifies the widgets array in place.
   * Returns the list of widgets that were moved, in array order.
   */
  resolveOverlaps(widgets: AnyWidgetConfig[], maxColumns: number): AnyWidgetConfig[] {
    const columns = clampToGridLine(maxColumns, MAX_GRID_COLUMNS);
    const occupiedCells = new Set<string>();
    const moves: AnyWidgetConfig[] = [];
    for (const widget of widgets) {
      if (widget.zone === 'banner') continue;
      const clamped = this.bringIntoGrid(widget, columns);
      if (clamped || this.overlapsCells(widget, occupiedCells)) {
        moves.push(widget);
        continue;
      }
      this.occupy(widget, occupiedCells);
    }

    for (const widget of moves) {
      if (this.overlapsCells(widget, occupiedCells)) {
        const newPos = this.findAvailablePositionWithOccupied(widget.colSpan, widget.rowSpan, columns, occupiedCells);
        widget.col = newPos.col;
        widget.row = newPos.row;
      }
      this.occupy(widget, occupiedCells);
    }

    return moves;
  }

  private overlapsCells(widget: AnyWidgetConfig, occupiedCells: Set<string>): boolean {
    const cells = this.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan);
    return cells.some(c => occupiedCells.has(`${c.row},${c.col}`));
  }

  private occupy(widget: AnyWidgetConfig, occupiedCells: Set<string>): void {
    for (const cell of this.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan)) {
      occupiedCells.add(`${cell.row},${cell.col}`);
    }
  }

  /**
   * Brings a widget into a grid of `columns` columns (see resolveOverlaps) and tells whether its column, column span
   * or row changed.
   */
  private bringIntoGrid(widget: AnyWidgetConfig, columns: number): boolean {
    const stored = { col: widget.col, row: widget.row, colSpan: widget.colSpan };
    widget.colSpan = clampToGridLine(widget.colSpan, columns);
    widget.rowSpan = clampToGridLine(widget.rowSpan, MAX_GRID_ROWS);
    widget.row = clampToGridLine(widget.row, MAX_WIDGET_ROW);
    widget.col = clampToGridLine(widget.col, columns - widget.colSpan + 1);
    return widget.col !== stored.col || widget.row !== stored.row || widget.colSpan !== stored.colSpan;
  }

  /**
   * Returns a copy of the widgets in the same order in which the widget `fixedId` keeps its position
   * and every widget it overlaps moves to the first free position. Of widgets that already lay on top of each other,
   * the later one moves too. Every other widget stays, and its cells are kept free of the widgets that move.
   * The widget `fixedId` is brought into the grid first (a drop reported past the last column its span fits), so it
   * keeps that brought-in position and the widgets on it move.
   */
  resolveOverlapsAround(widgets: AnyWidgetConfig[], fixedId: string, maxColumns: number): AnyWidgetConfig[] {
    const copies = widgets.map(widget => ({ ...widget }));
    const fixed = copies.find(widget => widget.id === fixedId);
    if (!fixed || fixed.zone === 'banner') return copies;
    this.bringIntoGrid(fixed, clampToGridLine(maxColumns, MAX_GRID_COLUMNS));

    const stays: AnyWidgetConfig[] = [fixed];
    const moves: AnyWidgetConfig[] = [];
    for (const widget of copies) {
      if (widget === fixed) continue;
      const collides = this.wouldCauseOverlap(stays, widget.id, widget.col, widget.row, widget.colSpan, widget.rowSpan);
      (collides ? moves : stays).push(widget);
    }
    this.resolveOverlaps([...stays, ...moves], maxColumns);
    return copies;
  }

  /**
   * Gets all widgets that would be outside the grid if columns were reduced.
   */
  getWidgetsOutOfBounds(widgets: AnyWidgetConfig[], newColumns: number): AnyWidgetConfig[] {
    return widgets.filter(w => w.col + w.colSpan - 1 > newColumns);
  }

  /**
   * Calculates the maximum row used by any widget.
   */
  getMaxRow(widgets: AnyWidgetConfig[]): number {
    if (widgets.length === 0) return 0;
    return Math.max(...widgets.map(w => w.row + w.rowSpan - 1));
  }

  /**
   * Creates a set of all occupied cell keys from the widgets.
   */
  private getOccupiedCells(widgets: AnyWidgetConfig[]): Set<string> {
    const occupiedCells = new Set<string>();
    for (const widget of widgets) {
      const cells = this.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan);
      for (const cell of cells) {
        occupiedCells.add(`${cell.row},${cell.col}`);
      }
    }
    return occupiedCells;
  }

  /**
   * Finds an available position using a pre-computed set of occupied cells.
   */
  private findAvailablePositionWithOccupied(
    colSpan: number,
    rowSpan: number,
    maxColumns: number,
    occupiedCells: Set<string>
  ): GridPosition {
    // Search row by row, column by column
    for (let row = 1; row <= MAX_GRID_ROWS; row++) {
      for (let col = 1; col <= maxColumns - colSpan + 1; col++) {
        const cells = this.getCells(col, row, colSpan, rowSpan);
        const fits = cells.every(c => c.col <= maxColumns && !occupiedCells.has(`${c.row},${c.col}`));

        if (fits) {
          return { col, row };
        }
      }
    }

    // Fallback: place at the bottom (find highest row in occupied cells)
    let maxRow = 1;
    for (const key of occupiedCells) {
      const [row] = key.split(',').map(Number);
      maxRow = Math.max(maxRow, row + 1);
    }
    return { col: 1, row: maxRow };
  }
}

/** @deprecated Use MeshBoardGridService instead */
export const DashboardGridService = MeshBoardGridService;
