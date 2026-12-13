import { describe, expect, it } from 'vitest';
import { buildSearchQuery, type SearchQueryInputs } from '../buildSearchQuery';

const base: SearchQueryInputs = {
  searchQuery: '',
  folderFilter: null,
  boardFilters: [],
  paletteFilters: [],
  showFavoritesOnly: false,
  showHidden: false,
  originFilter: null,
  dateRange: { start: null, end: null },
  imageBytes: null,
};

describe('buildSearchQuery', () => {
  it('prefers an image query over text and omits empty filters', () => {
    const imageBytes = new Uint8Array([1]);
    expect(buildSearchQuery({ ...base, searchQuery: 'cats', imageBytes })).toEqual({ imageBytes });
  });
  it('sends the recently added sort and leaves the shuffled default out', () => {
    expect(buildSearchQuery({ ...base, recentlyAdded: true })).toEqual({ recentlyAdded: true });
    expect(buildSearchQuery({ ...base, recentlyAdded: false })).toEqual({});
  });
  it('serializes date filters', () => {
    expect(
      buildSearchQuery({
        ...base,
        dateRange: { start: new Date('2026-01-01T00:00:00.000Z'), end: null },
      }),
    ).toEqual({ dateRange: { start: '2026-01-01T00:00:00.000Z', end: null } });
  });
});
