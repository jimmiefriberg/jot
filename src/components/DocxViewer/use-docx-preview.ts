import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { Options } from 'docx-preview';

import { openClickedWebLink } from '../../lib/links/open-clicked-web-link';
import { replaceSymbolFontBullets } from './symbol-bullets';

// Larger files are almost always image-heavy and render slowly; they open in the default app instead.
const MAXIMUM_FILE_SIZE = 50 * 1024 * 1024;

const RENDER_OPTIONS: Partial<Options> = {
  className: 'docx',
  inWrapper: true,
  breakPages: true,
  // Images as data: URLs, which the app's content security policy allows (blob: URLs it doesn't).
  useBase64URL: true,
  // Shown as Word's markup: comments highlighted with a 💬 to hover, insertions and deletions coloured.
  renderComments: true,
  renderChanges: true,
};

// The highlight docx-preview creates for commented text (`<className>-comments`).
const COMMENT_HIGHLIGHT = 'docx-comments';
const MARKUP_SELECTOR = 'ins, del, .docx-comment-ref';

export interface DocxPreview {
  errorMessage: string | null;
  /** Whether the document has comments or tracked changes. */
  hasMarkup: boolean;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Renders the Word document at `url` into the container as pages. */
export function useDocxPreview(containerRef: RefObject<HTMLDivElement | null>, url: string): DocxPreview {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasMarkup, setHasMarkup] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let isCancelled = false;

    async function showDocument(element: HTMLDivElement) {
      // docx-preview is only loaded the first time a Word document opens.
      const [{ renderAsync }, response] = await Promise.all([import('docx-preview'), fetch(url)]);
      if (!response.ok) throw new Error(`the file couldn't be read (${response.status})`);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > MAXIMUM_FILE_SIZE) throw new Error('it is over 50 MB. Open it in the default app instead');
      if (isCancelled) return;
      await renderAsync(bytes, element, undefined, RENDER_OPTIONS);
      for (const style of element.querySelectorAll('style')) {
        style.textContent = replaceSymbolFontBullets(style.textContent ?? '');
      }
      setHasMarkup(element.querySelector(MARKUP_SELECTOR) !== null);
    }

    async function showDocumentOrError(element: HTMLDivElement) {
      try {
        await showDocument(element);
      } catch (error) {
        if (!isCancelled) setErrorMessage(describeError(error));
      }
    }

    void showDocumentOrError(container);
    container.addEventListener('click', openClickedWebLink);
    return () => {
      isCancelled = true;
      container.removeEventListener('click', openClickedWebLink);
      container.replaceChildren();
      if ('highlights' in CSS) CSS.highlights.delete(COMMENT_HIGHLIGHT);
    };
  }, [containerRef, url]);

  return { errorMessage, hasMarkup };
}
