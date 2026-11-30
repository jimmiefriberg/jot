import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { CsvDocument } from '../../lib/csv/csv-model';
import { createSheetLayout } from '../../lib/spreadsheet/sheet-layout';
import type { SheetLayout } from '../../lib/spreadsheet/sheet-layout';
import { openDocumentInDefaultApp } from '../../lib/documents/document-actions';
import { useDocumentStore } from '../../lib/documents/document-store';
import { readSpreadsheet } from '../../lib/tauri/backend';
import type { Sheet } from '../../lib/tauri/backend';
import { CsvTable } from '../CsvTable/CsvTable';

const SPREADSHEET_QUERY_KEY = 'spreadsheet';

interface SheetTable {
  name: string;
  csv: CsvDocument;
  layout: SheetLayout;
}

// Tab-separated, so copied cells paste straight into another spreadsheet.
function toSheetTable(sheet: Sheet): SheetTable {
  const columnCount = sheet.rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  return {
    name: sheet.name,
    csv: { rows: sheet.rows, columnCount, delimiter: '\t', newline: '\n', hasTrailingNewline: false },
    layout: createSheetLayout(sheet.formatting),
  };
}

async function loadSheetTables(path: string): Promise<SheetTable[]> {
  const result = await readSpreadsheet(path);
  if (!result.isOk) throw new Error(result.error);
  return result.value.map(toSheetTable);
}

interface SheetTabProps {
  name: string;
  index: number;
  isActive: boolean;
  onSelect: (index: number) => void;
}

function SheetTab({ name, index, isActive, onSelect }: SheetTabProps) {
  function handleClick() {
    onSelect(index);
  }

  return (
    <button role="tab" aria-selected={isActive} className={isActive ? 'is-active' : undefined} onClick={handleClick}>
      {name}
    </button>
  );
}

interface WorkbookProps {
  path: string;
}

function Workbook({ path }: WorkbookProps) {
  const modifiedTime = useDocumentStore((state) => state.modifiedTime);
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  // Keyed by the modified time, so a workbook changed on disk is read afresh.
  const workbook = useQuery({
    queryKey: [SPREADSHEET_QUERY_KEY, path, modifiedTime],
    queryFn: () => loadSheetTables(path),
  });

  if (workbook.isError) {
    return (
      <div className="formatted-view">
        <p className="empty-state">Couldn't read this spreadsheet: {workbook.error.message}</p>
      </div>
    );
  }
  if (!workbook.data) return null;

  const sheets = workbook.data;
  const activeSheet = sheets[Math.min(activeSheetIndex, sheets.length - 1)];

  return (
    <div className="spreadsheet-view">
      <div className="spreadsheet-sheet">
        {activeSheet && <CsvTable key={activeSheet.name} csv={activeSheet.csv} sheetName={activeSheet.name} sheetLayout={activeSheet.layout} />}
      </div>
      <div className="spreadsheet-footer">
        <div className="segmented-control" role="tablist" aria-label="Sheets">
          {sheets.map((sheet, index) => (
            <SheetTab key={sheet.name} name={sheet.name} index={index} isActive={sheet === activeSheet} onSelect={setActiveSheetIndex} />
          ))}
        </div>
        <span className="file-preview-note">Read-only</span>
        <button onClick={openDocumentInDefaultApp}>Open in Default App</button>
      </div>
    </div>
  );
}

/** A workbook (.xlsx, .xls, .ods, …) shown read-only: one table per sheet, with sheet tabs below. */
export function SpreadsheetViewer() {
  const path = useDocumentStore((state) => state.path);
  if (!path) return null;
  return <Workbook path={path} />;
}
