import { expect, test } from 'bun:test';

import type { CellStyle, SheetFormatting } from '../tauri/backend';
import { createSheetLayout } from './sheet-layout';

const PLAIN: CellStyle = {
  isBold: false,
  isItalic: false,
  isUnderlined: false,
  isStruckThrough: false,
  wrapsText: false,
  color: null,
  background: null,
  horizontalAlign: null,
  verticalAlign: null,
};

const FORMATTING: SheetFormatting = {
  styles: [PLAIN, { ...PLAIN, isBold: true, background: '#1f4e78', isUnderlined: true, isStruckThrough: true }, { ...PLAIN, wrapsText: true }],
  styleIds: [[1], [0, 2]],
  // A1:C2 is one block.
  merges: [{ firstRow: 0, firstColumn: 0, lastRow: 1, lastColumn: 2 }],
  columnWidths: [64, 64, 64, 64],
  rowHeights: [40, 20, 20],
};

test('a merged block draws one wide cell per row, styled like its first cell, with the value only once', () => {
  const layout = createSheetLayout(FORMATTING);
  const [first, ...coveredInFirstRow] = layout.getRowLayout(0, 4).cells;
  expect(first?.colSpan).toBe(3);
  expect(first?.style).toEqual({ fontWeight: 700, background: '#1f4e78', textDecoration: 'underline line-through' });
  expect(first?.isMergeContinuation).toBe(false);
  expect(first?.className).toBe('continues-below');
  expect(coveredInFirstRow).toEqual([null, null, {}]);

  const second = layout.getRowLayout(1, 4).cells[0];
  expect(second?.isMergeContinuation).toBe(true);
  expect(second?.className).toBeUndefined();
});

test('rows outside merges use their own styles and heights, and are worked out once', () => {
  const layout = createSheetLayout(FORMATTING);
  const row = layout.getRowLayout(2, 2);
  expect(row.height).toBe(20);
  expect(row.cells).toEqual([{}, {}]);
  expect(layout.getRowLayout(2, 2)).toBe(row);
});
