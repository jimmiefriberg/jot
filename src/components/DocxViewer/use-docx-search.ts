import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { findTextMatches } from '../../lib/search/text-matches';
import type { MatchCount, TextSegment } from '../../lib/search/text-matches';

// CSS highlight names, styled in global.css.
const MATCH_HIGHLIGHT = 'preview-search-match';
const CURRENT_MATCH_HIGHLIGHT = 'preview-search-current';
const BLOCK_SELECTOR = 'p, li, td, th, h1, h2, h3, h4, h5, h6';
// Text the reader can't see: style sheets, comment popovers, and deletions while markup is hidden.
const HIDDEN_TEXT_SELECTOR = 'style, .docx-comment-popover, .hides-markup del';

function canHighlight(): boolean {
  return typeof Highlight !== 'undefined' && 'highlights' in CSS;
}

function setHighlight(name: string, ranges: Range[]) {
  if (canHighlight()) CSS.highlights.set(name, new Highlight(...ranges));
}

function clearHighlights() {
  if (!canHighlight()) return;
  CSS.highlights.delete(MATCH_HIGHLIGHT);
  CSS.highlights.delete(CURRENT_MATCH_HIGHLIGHT);
}

/** The visible text nodes of the document in reading order, and their text as search segments. */
function collectText(container: HTMLElement) {
  const nodes: Text[] = [];
  const segments: TextSegment[] = [];
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let previousBlock: Element | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!(node instanceof Text) || !parent || parent.closest(HIDDEN_TEXT_SELECTOR)) continue;
    const block = parent.closest(BLOCK_SELECTOR);
    nodes.push(node);
    segments.push({ text: node.data, startsBlock: block !== previousBlock });
    previousBlock = block;
  }
  return { nodes, segments };
}

/** Search in a rendered Word document: every match highlighted, the current one scrolled into view. */
export function useDocxSearch(containerRef: RefObject<HTMLDivElement | null>) {
  const matchesRef = useRef<Range[]>([]);
  const currentIndexRef = useRef(0);
  const [matchCount, setMatchCount] = useState<MatchCount | null>(null);

  // Highlights are global to the page, so they go when the document does.
  useEffect(() => clearHighlights, []);

  function showCurrentMatch() {
    const matches = matchesRef.current;
    const currentMatch = matches[currentIndexRef.current];
    setHighlight(CURRENT_MATCH_HIGHLIGHT, currentMatch ? [currentMatch] : []);
    currentMatch?.startContainer.parentElement?.scrollIntoView({ block: 'center' });
    setMatchCount({ current: currentMatch ? currentIndexRef.current + 1 : 0, total: matches.length });
  }

  function findText(query: string, isBackward: boolean, isAgain: boolean) {
    const container = containerRef.current;
    if (!container || !query) {
      matchesRef.current = [];
      clearHighlights();
      setMatchCount(null);
      return;
    }
    const total = matchesRef.current.length;
    if (isAgain && total > 0) {
      currentIndexRef.current = (currentIndexRef.current + (isBackward ? total - 1 : 1)) % total;
      showCurrentMatch();
      return;
    }
    const { nodes, segments } = collectText(container);
    matchesRef.current = findTextMatches(segments, query).map((match) => {
      const range = new Range();
      range.setStart(nodes[match.startSegment], match.startOffset);
      range.setEnd(nodes[match.endSegment], match.endOffset);
      return range;
    });
    currentIndexRef.current = 0;
    setHighlight(MATCH_HIGHLIGHT, matchesRef.current);
    showCurrentMatch();
  }

  return { matchCount, findText };
}
