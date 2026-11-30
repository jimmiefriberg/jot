/** Which match is selected (1-based) out of how many; 0 of 0 when nothing matches. */
export interface MatchCount {
  current: number;
  total: number;
}

/** A run of text in reading order. `startsBlock` marks the first run of a paragraph, heading or table cell. */
export interface TextSegment {
  text: string;
  startsBlock: boolean;
}

/** A match from an offset in one segment to an offset in the same or a later one (the end is exclusive). */
export interface TextMatch {
  startSegment: number;
  startOffset: number;
  endSegment: number;
  endOffset: number;
}

// Put between blocks; no query contains it, so a match never runs from one paragraph into the next.
const BLOCK_SEPARATOR = '\u0000';

/** The last segment starting at or before `position` (or strictly before it, for the end of a match). */
function findSegment(segmentStarts: number[], position: number, isEnd: boolean): number {
  let low = 0;
  let high = segmentStarts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const startsInside = isEnd ? segmentStarts[middle] < position : segmentStarts[middle] <= position;
    if (startsInside) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * Finds every case-insensitive match of `query` in the segments, including matches that cross runs within a block
 * (Word splits text into runs wherever formatting changes).
 */
export function findTextMatches(segments: TextSegment[], query: string): TextMatch[] {
  if (!query) return [];
  const needle = query.toLowerCase();
  const segmentStarts: number[] = [];
  let joinedText = '';
  for (const segment of segments) {
    if (segment.startsBlock && joinedText) joinedText += BLOCK_SEPARATOR;
    segmentStarts.push(joinedText.length);
    joinedText += segment.text.toLowerCase();
  }

  const matches: TextMatch[] = [];
  for (let index = joinedText.indexOf(needle); index !== -1; index = joinedText.indexOf(needle, index + needle.length)) {
    const end = index + needle.length;
    const startSegment = findSegment(segmentStarts, index, false);
    const endSegment = findSegment(segmentStarts, end, true);
    matches.push({ startSegment, startOffset: index - segmentStarts[startSegment], endSegment, endOffset: end - segmentStarts[endSegment] });
  }
  return matches;
}
