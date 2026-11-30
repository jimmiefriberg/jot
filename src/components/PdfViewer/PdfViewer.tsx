import { useRef } from 'react';

import 'pdfjs-dist/web/pdf_viewer.css';

import { useViewCommands } from '../../lib/commands/use-view-commands';
import { useDocumentStore } from '../../lib/documents/document-store';
import { openDocumentInDefaultApp } from '../../lib/documents/document-actions';
import { localFileUrl } from '../../lib/tauri/backend';
import { usePdfViewer } from './use-pdf-viewer';
import { PreviewSearchField, usePreviewSearch } from '../PreviewSearchField/PreviewSearchField';

interface PdfPagesProps {
  url: string;
}

/** A read-only PDF with search (⌘F) and zoom in the toolbar and on ⌘+ / ⌘− / ⌘0 (and trackpad pinch). */
function PdfPages({ url }: PdfPagesProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { zoomPercent, errorMessage, matchCount, findText, zoomIn, zoomOut, resetZoom } = usePdfViewer(containerRef, url);
  const search = usePreviewSearch(findText);

  useViewCommands({
    'view.zoomIn': zoomIn,
    'view.zoomOut': zoomOut,
    'view.zoomReset': resetZoom,
    'edit.find': search.focusSearch,
    'edit.findNext': search.findNext,
    'edit.findPrevious': search.findPrevious,
  });

  return (
    <>
      <div className="view-toolbar">
        <div className="toolbar-group">
          <button onClick={zoomOut} title="Zoom out (⌘−)" aria-label="Zoom out">
            −
          </button>
          <button className="pdf-zoom-level" onClick={resetZoom} title="Fit to window (⌘0)">
            {zoomPercent === null ? '…' : `${zoomPercent}%`}
          </button>
          <button onClick={zoomIn} title="Zoom in (⌘+)" aria-label="Zoom in">
            +
          </button>
        </div>
        <PreviewSearchField search={search} matchCount={matchCount} label="Search the PDF" />
        <span className="file-preview-note" />
        <div className="toolbar-group">
          <button onClick={openDocumentInDefaultApp}>Open in Default App</button>
        </div>
      </div>
      {errorMessage && <p className="empty-state">Couldn't show this PDF: {errorMessage}</p>}
      <div className="pdf-pages-area">
        {/* pdf.js needs an absolutely positioned scroll container with a `.pdfViewer` element inside. */}
        <div ref={containerRef} className="pdf-pages" tabIndex={-1}>
          <div className="pdfViewer" />
        </div>
      </div>
    </>
  );
}

export function PdfViewer() {
  const path = useDocumentStore((state) => state.path);
  const modifiedTime = useDocumentStore((state) => state.modifiedTime);
  if (!path) return null;
  // Keyed by the modified time, so a PDF changed on disk is shown afresh.
  return (
    <div className="formatted-view file-preview">
      <PdfPages key={modifiedTime} url={localFileUrl(path)} />
    </div>
  );
}
