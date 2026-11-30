import { memo } from 'react';
import type { ReactNode } from 'react';

import type { RowLayout } from '../../lib/spreadsheet/sheet-layout';

interface CsvRowProps {
  rowIndex: number;
  cells: string[];
  columnCount: number;
  isHeader: boolean;
  isRowSelected: boolean;
  /** First and last highlighted column in this row, or -1 when none is. */
  selectedFrom: number;
  selectedTo: number;
  editingColumn: number;
  editor: ReactNode;
  /** Columns of numbers, right-aligned so digits line up. */
  numericColumns: Set<number>;
  /** For body rows: the row's place in the drawn list, and the callback that measures its height. */
  virtualIndex?: number;
  measureRef?: (element: HTMLTableRowElement | null) => void;
  /** A workbook row: its height, cell styles and merged cells. */
  layout?: RowLayout;
}

function cellClassName(isSelected: boolean, isNumeric: boolean, layoutClassName: string | undefined): string | undefined {
  const classNames = [isSelected && 'is-selected', isNumeric && 'is-numeric', layoutClassName].filter(Boolean);
  return classNames.length > 0 ? classNames.join(' ') : undefined;
}

/** One table row. Memoised because big tables re-render on every selection change, but only a few rows change. */
export const CsvRow = memo(function CsvRow({
  rowIndex,
  cells,
  columnCount,
  isHeader,
  isRowSelected,
  selectedFrom,
  selectedTo,
  editingColumn,
  editor,
  numericColumns,
  virtualIndex,
  measureRef,
  layout,
}: CsvRowProps) {
  const CellTag = isHeader ? 'th' : 'td';
  const columnIndexes = Array.from({ length: columnCount }, (_, columnIndex) => columnIndex);

  function renderCell(columnIndex: number) {
    const cellLayout = layout?.cells[columnIndex];
    // Covered by a merged cell to its left.
    if (cellLayout === null) return null;
    const isSelected = columnIndex >= selectedFrom && columnIndex <= selectedTo;
    // A merged block shows its value once, in its first row.
    const value = cellLayout?.isMergeContinuation ? '' : cells[columnIndex];
    return (
      <CellTag
        key={columnIndex}
        className={cellClassName(isSelected, !isHeader && numericColumns.has(columnIndex), cellLayout?.className)}
        style={cellLayout?.style}
        colSpan={cellLayout?.colSpan}
        data-row={rowIndex}
        data-column={columnIndex}
      >
        {columnIndex === editingColumn ? editor : value}
      </CellTag>
    );
  }

  return (
    <tr
      ref={measureRef}
      data-index={virtualIndex}
      className={isHeader ? 'csv-header-row' : undefined}
      style={layout ? { height: layout.height } : undefined}
    >
      <th className={`csv-row-number${isRowSelected ? ' is-selected' : ''}`} data-row-header={rowIndex}>
        {rowIndex + 1}
      </th>
      {columnIndexes.map(renderCell)}
    </tr>
  );
});
