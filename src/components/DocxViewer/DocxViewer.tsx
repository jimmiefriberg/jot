import { useRef, useState } from 'react';

import { useViewCommands } from '../../lib/commands/use-view-commands';
import { openDocumentInDefaultApp } from '../../lib/documents/document-actions';
import { useDocumentStore } from '../../lib/documents/document-store';
import { localFileUrl } from '../../lib/tauri/backend';
import { useDocxPreview } from './use-docx-preview';
import { useDocxSearch } from './use-docx-search';
import { PreviewSearchField, usePreviewSearch } from '../PreviewSearchField/PreviewSearchField';

interface DocxPagesProps {
  url: string;
}

function DocxPages({ url }: DocxPagesProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { errorMessage, hasMarkup } = useDocxPreview(containerRef, url);
  const { matchCount, findText } = useDocxSearch(containerRef);
  const search = usePreviewSearch(findText);
  const [isShowingMarkup, setIsShowingMarkup] = useState(true);

  useViewCommands({
    'edit.find': search.focusSearch,
    'edit.findNext': search.findNext,
    'edit.findPrevious': search.findPrevious,
  });

  function handleToggleMarkup() {
    setIsShowingMarkup(!isShowingMarkup);
    // Hiding deletions changes the text, so search again once the view has updated.
    requestAnimationFrame(function searchAgain() {
      findText(search.query, false, false);
    });
  }

  return (
    <>
      <div className="view-toolbar">
        <PreviewSearchField search={search} matchCount={matchCount} label="Search the document" />
        {hasMarkup && (
          <div className="toolbar-group">
            <button
              className={isShowingMarkup ? 'is-active' : undefined}
              onClick={handleToggleMarkup}
              aria-pressed={isShowingMarkup}
              title="Show comments and tracked changes"
            >
              Markup
            </button>
          </div>
        )}
        <span className="file-preview-note">Read-only</span>
        <div className="toolbar-group">
          <button onClick={openDocumentInDefaultApp}>Open in Default App</button>
        </div>
      </div>
      {errorMessage && <p className="empty-state">Couldn't show this document: {errorMessage}.</p>}
      <div ref={containerRef} className={isShowingMarkup ? 'docx-pages' : 'docx-pages hides-markup'} />
    </>
  );
}

/** A Word document (.docx) shown read-only as pages, drawn by docx-preview, with search and Word's markup. */
export function DocxViewer() {
  const path = useDocumentStore((state) => state.path);
  const modifiedTime = useDocumentStore((state) => state.modifiedTime);
  if (!path) return null;
  // Keyed by the modified time, so a document changed on disk is shown afresh.
  return (
    <div className="formatted-view docx-viewer">
      <DocxPages key={modifiedTime} url={localFileUrl(path)} />
    </div>
  );
}
