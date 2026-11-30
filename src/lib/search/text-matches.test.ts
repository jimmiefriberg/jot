import { expect, test } from 'bun:test';

import { findTextMatches } from './text-matches';

test('finds matches case-insensitively, across runs of one paragraph but not across paragraphs', () => {
  const segments = [
    { text: 'Quarterly ', startsBlock: true },
    { text: 'Rep', startsBlock: false },
    { text: 'ort', startsBlock: false },
    { text: 'report two', startsBlock: true },
  ];
  expect(findTextMatches(segments, 'report')).toEqual([
    { startSegment: 1, startOffset: 0, endSegment: 2, endOffset: 3 },
    { startSegment: 3, startOffset: 0, endSegment: 3, endOffset: 6 },
  ]);
  expect(findTextMatches(segments, 'reporttwo')).toEqual([]);
  expect(findTextMatches(segments, 'ortrep')).toEqual([]);
  expect(findTextMatches(segments, '')).toEqual([]);
});
