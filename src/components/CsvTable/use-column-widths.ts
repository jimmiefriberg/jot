import { useState } from 'react';

import { useDocumentStore } from '../../lib/documents/document-store';

const STORAGE_KEY_PREFIX = 'csv-column-widths:';
export const DEFAULT_COLUMN_WIDTH = 180;

function storageKey(path: string | null): string | null {
  return path ? `${STORAGE_KEY_PREFIX}${path}` : null;
}

/** Each sheet of a workbook keeps its own widths. */
function tablePath(path: string | null, sheetName: string | undefined): string | null {
  return path && sheetName !== undefined ? `${path}#${sheetName}` : path;
}

function readStoredWidths(path: string | null): number[] {
  const key = storageKey(path);
  if (!key) return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored) ? stored.map((width) => (typeof width === 'number' ? width : DEFAULT_COLUMN_WIDTH)) : [];
  } catch {
    return [];
  }
}

function storeWidths(path: string | null, widths: number[]) {
  const key = storageKey(path);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(widths));
  } catch {
    // Storage can be unavailable; widths then only last while the window is open.
  }
}

/**
 * Column widths of the table, remembered per file (and per sheet of a workbook).
 * Columns never resized use `fileWidths` (a workbook's own widths), or the default.
 */
export function useColumnWidths(sheetName?: string, fileWidths: number[] = []) {
  const path = tablePath(useDocumentStore((state) => state.path), sheetName);
  const [columnWidths, setColumnWidths] = useState<number[]>(() => readStoredWidths(path));

  function getUnchangedWidth(columnIndex: number): number {
    return fileWidths[columnIndex] ?? DEFAULT_COLUMN_WIDTH;
  }

  function getColumnWidth(columnIndex: number): number {
    return columnWidths[columnIndex] ?? getUnchangedWidth(columnIndex);
  }

  function setColumnWidth(columnIndex: number, width: number) {
    setColumnWidths((current) => {
      const next = Array.from({ length: Math.max(current.length, columnIndex + 1) }, (_, index) => current[index] ?? getUnchangedWidth(index));
      next[columnIndex] = Math.round(width);
      storeWidths(path, next);
      return next;
    });
  }

  return { getColumnWidth, setColumnWidth };
}
