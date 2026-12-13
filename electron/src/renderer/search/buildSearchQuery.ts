import type { Query } from 'shared';
import type { OriginFilter } from '../stores/uiStore';

export interface SearchQueryInputs {
  searchQuery: string;
  folderFilter: number | null;
  boardFilters: string[];
  paletteFilters: string[];
  showFavoritesOnly: boolean;
  showHidden: boolean;
  dateRange: { start: Date | null; end: Date | null };
  originFilter: OriginFilter;
  imageBytes: Uint8Array | null;
  recentlyAdded?: boolean;
}

export function buildSearchQuery(inputs: SearchQueryInputs): Query {
  const query: Query = {};
  const text = inputs.searchQuery.trim();
  if (inputs.imageBytes) query.imageBytes = inputs.imageBytes;
  else if (text) query.text = text;
  if (inputs.folderFilter !== null) query.folderId = inputs.folderFilter;
  if (inputs.boardFilters.length) query.boards = inputs.boardFilters;
  if (inputs.paletteFilters.length) query.palette = inputs.paletteFilters;
  if (inputs.showFavoritesOnly) query.favorites = true;
  if (inputs.showHidden) query.includeHidden = true;
  if (inputs.originFilter) query.origin = inputs.originFilter;
  const start = inputs.dateRange.start?.toISOString() ?? null;
  const end = inputs.dateRange.end?.toISOString() ?? null;
  if (start || end) query.dateRange = { start, end };
  if (inputs.recentlyAdded) query.recentlyAdded = true;
  return query;
}
