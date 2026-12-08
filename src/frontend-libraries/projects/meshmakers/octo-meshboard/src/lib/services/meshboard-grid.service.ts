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
 * Highest row the position search looks at, and the upper bound for the row and the row span of a stored widget.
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

function clampToRange(value: number, max: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(1, Math.round(value)), Math.max(1, max)) : 1;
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
   * Banner-zone widgets are rendered outside the grid and take no part.
   * Modifies the widgets array in place.
   * Returns the list of widgets that were moved.
   */
  resolveOverlaps(widgets: AnyWidgetConfig[], maxColumns: number): AnyWidgetConfig[] {
    const columns = clampToRange(maxColumns, MAX_GRID_COLUMNS);
    const occupiedCells = new Set<string>();
    const moves: AnyWidgetConfig[] = [];
    for (const widget of widgets) {
      if (widget.zone === 'banner') continue;
      widget.colSpan = clampToRange(widget.colSpan, columns);
      widget.rowSpan = clampToRange(widget.rowSpan, MAX_GRID_ROWS);
      widget.row = clampToRange(widget.row, MAX_WIDGET_ROW);
      widget.col = clampToRange(widget.col, columns - widget.colSpan + 1);
      const cells = this.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan);
      if (cells.some(c => occupiedCells.has(`${c.row},${c.col}`))) {
        moves.push(widget);
        continue;
      }
      for (const cell of cells) {
        occupiedCells.add(`${cell.row},${cell.col}`);
      }
    }

    for (const widget of moves) {
      const newPos = this.findAvailablePositionWithOccupied(widget.colSpan, widget.rowSpan, columns, occupiedCells);
      widget.col = newPos.col;
      widget.row = newPos.row;
      for (const cell of this.getCells(widget.col, widget.row, widget.colSpan, widget.rowSpan)) {
        occupiedCells.add(`${cell.row},${cell.col}`);
      }
    }

    return moves;
  }

  /**
   * Returns a copy of the widgets in the same order in which the widget `fixedId` keeps its position
   * and every widget it overlaps moves to the first free position. Of widgets that already lay on top of each other,
   * the later one moves too. Every other widget stays, and its cells are kept free of the widgets that move.
   */
  resolveOverlapsAround(widgets: AnyWidgetConfig[], fixedId: string, maxColumns: number): AnyWidgetConfig[] {
    const copies = widgets.map(widget => ({ ...widget }));
    const fixed = copies.find(widget => widget.id === fixedId);
    if (!fixed || fixed.zone === 'banner') return copies;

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
