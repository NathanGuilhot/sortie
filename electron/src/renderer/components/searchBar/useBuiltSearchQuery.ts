import { useMemo } from 'react';
import { Query } from 'shared';

interface UseBuiltSearchQueryArgs {
  searchQuery: string;
  folderFilter: number | null;
  boardFilters: string[];
  paletteFilters: string[];
  showFavoritesOnly: boolean;
  showHidden: boolean;
  dateRange: { start: Date | null; end: Date | null };
  imageBytes: Uint8Array | null;
}

export function useBuiltSearchQuery({
  searchQuery,
  folderFilter,
  boardFilters,
  paletteFilters,
  showFavoritesOnly,
  showHidden,
  dateRange,
  imageBytes,
}: UseBuiltSearchQueryArgs): Query {
  const dateStart = dateRange.start ? dateRange.start.toISOString() : null;
  const dateEnd = dateRange.end ? dateRange.end.toISOString() : null;

  return useMemo(() => {
    const query: Query = {};
    const text = searchQuery.trim();

    if (imageBytes) query.imageBytes = imageBytes;
    else if (text) query.text = text;

    if (folderFilter !== null) query.folderId = folderFilter;
    if (boardFilters.length > 0) query.boards = boardFilters;
    if (paletteFilters.length > 0) query.palette = paletteFilters;
    if (showFavoritesOnly) query.favorites = true;
    if (showHidden) query.includeHidden = true;
    if (dateStart || dateEnd) query.dateRange = { start: dateStart, end: dateEnd };

    return query;
  }, [
    searchQuery,
    imageBytes,
    folderFilter,
    boardFilters,
    paletteFilters,
    showFavoritesOnly,
    showHidden,
    dateStart,
    dateEnd,
  ]);
}
