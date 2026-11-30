import type { CSSProperties } from 'react';

import type { CellStyle, Merge, SheetFormatting } from '../tauri/backend';

/** How one table cell is drawn. */
export interface CellLayout {
  style?: CSSProperties;
  /** Wrapping, or the cell continuing a merged block below. */
  className?: string;
  colSpan?: number;
  /** A row of a merged block below its first: drawn empty, so the value shows once. */
  isMergeContinuation?: boolean;
}

/** How one table row is drawn. A `null` cell is covered by a merged cell to its left and not drawn. */
export interface RowLayout {
  height: number;
  cells: (CellLayout | null)[];
}

/** Column widths, plus each row's cell styles and merges. */
export interface SheetLayout {
  columnWidths: number[];
  getRowLayout: (rowIndex: number, columnCount: number) => RowLayout;
}

const EMPTY_CELL: CellLayout = {};

function toCssStyle(cellStyle: CellStyle): CSSProperties | undefined {
  const textDecoration = [cellStyle.isUnderlined && 'underline', cellStyle.isStruckThrough && 'line-through'].filter(Boolean).join(' ');
  const style: CSSProperties = {
    fontWeight: cellStyle.isBold ? 700 : undefined,
    fontStyle: cellStyle.isItalic ? 'italic' : undefined,
    textDecoration: textDecoration || undefined,
    color: cellStyle.color ?? undefined,
    background: cellStyle.background ?? undefined,
    textAlign: cellStyle.horizontalAlign ?? undefined,
    verticalAlign: cellStyle.verticalAlign ?? undefined,
  };
  return Object.values(style).some((value) => value !== undefined) ? style : undefined;
}

function toCellLayout(cellStyle: CellStyle): CellLayout {
  return { style: toCssStyle(cellStyle), className: cellStyle.wrapsText ? 'wraps-text' : undefined };
}

/** The merges that touch each row, so a row finds its merges without scanning them all. */
function groupMergesByRow(merges: Merge[]): Map<number, Merge[]> {
  const mergesByRow = new Map<number, Merge[]>();
  for (const merge of merges) {
    for (let row = merge.firstRow; row <= merge.lastRow; row++) {
      mergesByRow.set(row, [...(mergesByRow.get(row) ?? []), merge]);
    }
  }
  return mergesByRow;
}

/**
 * Turns a sheet's formatting into what the table draws. Rows are worked out when first drawn and then kept,
 * so the same row always gets the same object and memoised rows don't redraw.
 */
export function createSheetLayout(formatting: SheetFormatting): SheetLayout {
  const cellLayouts = formatting.styles.map(toCellLayout);
  const mergesByRow = groupMergesByRow(formatting.merges);
  const rowLayouts = new Map<number, RowLayout>();

  function getCellLayout(rowIndex: number, columnIndex: number): CellLayout {
    return cellLayouts[formatting.styleIds[rowIndex]?.[columnIndex] ?? 0] ?? EMPTY_CELL;
  }

  function getMergedCellLayout(rowIndex: number, merge: Merge): CellLayout {
    const anchor = getCellLayout(merge.firstRow, merge.firstColumn);
    const continuesBelow = rowIndex < merge.lastRow;
    const className = [anchor.className, continuesBelow && 'continues-below'].filter(Boolean).join(' ');
    return {
      ...anchor,
      className: className || undefined,
      colSpan: merge.lastColumn - merge.firstColumn + 1,
      isMergeContinuation: rowIndex > merge.firstRow,
    };
  }

  function buildRowLayout(rowIndex: number, columnCount: number): RowLayout {
    const merges = mergesByRow.get(rowIndex) ?? [];
    const cells: (CellLayout | null)[] = [];
    for (let columnIndex = 0; columnIndex < columnCount; columnIndex++) {
      const merge = merges.find((candidate) => columnIndex >= candidate.firstColumn && columnIndex <= candidate.lastColumn);
      if (!merge) cells.push(getCellLayout(rowIndex, columnIndex));
      else if (columnIndex === merge.firstColumn) cells.push(getMergedCellLayout(rowIndex, merge));
      else cells.push(null);
    }
    return { height: formatting.rowHeights[rowIndex] ?? 0, cells };
  }

  function getRowLayout(rowIndex: number, columnCount: number): RowLayout {
    const cached = rowLayouts.get(rowIndex);
    if (cached && cached.cells.length === columnCount) return cached;
    const rowLayout = buildRowLayout(rowIndex, columnCount);
    rowLayouts.set(rowIndex, rowLayout);
    return rowLayout;
  }

  return { columnWidths: formatting.columnWidths, getRowLayout };
}
