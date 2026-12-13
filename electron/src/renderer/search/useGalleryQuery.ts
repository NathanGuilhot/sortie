import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { buildSearchQuery } from './buildSearchQuery';
import { useImageStore } from '../stores/imageStore';
import { useUIStore } from '../stores/uiStore';

export function useGalleryQuery(scrollContainerRef: RefObject<HTMLDivElement | null>) {
  const searchQuery = useUIStore((s) => s.searchQuery);
  const dateRange = useUIStore((s) => s.dateRange);
  const boardFilters = useUIStore((s) => s.boardFilters);
  const showHidden = useUIStore((s) => s.showHidden);
  const showFavoritesOnly = useUIStore((s) => s.showFavoritesOnly);
  const folderFilter = useUIStore((s) => s.folderFilter);
  const paletteFilters = useUIStore((s) => s.paletteFilters);
  const originFilter = useUIStore((s) => s.originFilter);
  const recentlyAdded = useUIStore((s) => s.recentlyAdded);
  const originDataRevision = useUIStore((s) => s.originDataRevision);
  const activeImageQuery = useImageStore((s) => s.activeImageQuery);
  const runQuery = useImageStore((s) => s.runQuery);
  const query = useMemo(() => {
    void originDataRevision;
    return buildSearchQuery({
      searchQuery,
      dateRange,
      boardFilters,
      showHidden,
      showFavoritesOnly,
      folderFilter,
      paletteFilters,
      originFilter,
      imageBytes: activeImageQuery?.bytes ?? null,
      recentlyAdded,
    });
  }, [
    searchQuery,
    dateRange,
    boardFilters,
    showHidden,
    showFavoritesOnly,
    folderFilter,
    paletteFilters,
    originFilter,
    recentlyAdded,
    originDataRevision,
    activeImageQuery,
  ]);
  // No debounce on the first query. Set inside the timer so StrictMode's
  // discarded first effect doesn't count as the first run.
  const hasRunRef = useRef(false);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        hasRunRef.current = true;
        void runQuery(query);
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      },
      hasRunRef.current ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query, runQuery, scrollContainerRef]);
  return query;
}
