import { useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';

import type { MatchCount } from '../../lib/search/text-matches';
import { Icon } from '../Icon/Icon';

/** Searches for `query`, highlighting every match; `isAgain` steps to the next or previous match of the same text. */
export type FindText = (query: string, isBackward: boolean, isAgain: boolean) => void;

export type PreviewSearch = ReturnType<typeof usePreviewSearch>;

/** The search box state of a preview (PDF, Word), plus the actions for ⌘F, ⌘G and ⇧⌘G. */
export function usePreviewSearch(findText: FindText) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  function changeQuery(nextQuery: string) {
    setQuery(nextQuery);
    findText(nextQuery, false, false);
  }

  function focusSearch() {
    inputRef.current?.focus();
    inputRef.current?.select();
  }

  function findNext() {
    findText(query, false, true);
  }

  function findPrevious() {
    findText(query, true, true);
  }

  return { inputRef, query, changeQuery, focusSearch, findNext, findPrevious };
}

function describeMatches(matchCount: MatchCount | null): string {
  if (!matchCount) return '';
  if (matchCount.total === 0) return 'No matches';
  return `${matchCount.current} of ${matchCount.total}`;
}

interface PreviewSearchFieldProps {
  search: PreviewSearch;
  matchCount: MatchCount | null;
  label: string;
}

/** The toolbar search box: ↩ / ⇧↩ step through matches, Esc clears. */
export function PreviewSearchField({ search, matchCount, label }: PreviewSearchFieldProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    search.changeQuery(event.target.value);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) search.findPrevious();
      else search.findNext();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      search.changeQuery('');
      event.currentTarget.blur();
    }
  }

  return (
    <div className="toolbar-search">
      <Icon name="search" size={14} />
      <input
        ref={search.inputRef}
        value={search.query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Search (⌘F)"
        spellCheck={false}
        aria-label={label}
      />
      {search.query && <span className="toolbar-search-count">{describeMatches(matchCount)}</span>}
    </div>
  );
}
