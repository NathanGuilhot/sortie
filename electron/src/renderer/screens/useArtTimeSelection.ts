import { useEffect, useMemo, useRef, useState } from 'react';
import { isPaginatedSearchQuery, type ImagePage, type Query, type SearchResult } from 'shared';
import { buildSearchQuery } from '../search/buildSearchQuery';
import { runIpcTask } from '../ipc';
import { toast } from '../stores/toastStore';

// A session draws from one page of this size. Keyword and color searches only
// return one ranked page, so their match count stops here too.
export const MAX_SESSION_IMAGES = 300;
// A ranked search also returns weak matches lower down, so a session draws
// from its best matches first.
const TOP_MATCHES = 50;
export const COUNT_PRESETS = [5, 10, 15, 20, 30];
export const INTERVAL_PRESETS = [30, 45, 60, 120, 300, 600];

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest}s` : ''}`;
}

async function fetchPool(query: Query): Promise<ImagePage<SearchResult>> {
  if (!isPaginatedSearchQuery(query)) {
    return window.sortieAPI.query({ ...query, limit: MAX_SESSION_IMAGES, offset: 0 });
  }
  // Filter-only results come in a cached random order, so a page at a random
  // offset is a fresh sample of every match, where offset 0 is always the same.
  const { total } = await window.sortieAPI.query({ ...query, limit: 1, offset: 0 });
  const offset = Math.floor(Math.random() * (Math.max(0, total - MAX_SESSION_IMAGES) + 1));
  return window.sortieAPI.query({ ...query, limit: MAX_SESSION_IMAGES, offset });
}

interface Pool {
  query: Query;
  deal: number;
  images: SearchResult[];
  matchLabel: string;
  failed: boolean;
}

export function useArtTimeSelection() {
  const [text, setText] = useState('');
  const [imageQuery, setImageQuery] = useState<{ bytes: Uint8Array; previewUrl: string } | null>(
    null,
  );
  const [boards, setBoards] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [favorites, setFavorites] = useState(false);
  const [count, setCountState] = useState(10);
  const [intervalSec, setIntervalSec] = useState(60);
  const [deal, setDeal] = useState(0);
  const [pool, setPool] = useState<Pool | null>(null);

  const query = useMemo(
    () =>
      buildSearchQuery({
        searchQuery: text,
        boardFilters: boards,
        paletteFilters: colors,
        showFavoritesOnly: favorites,
        folderFilter: null,
        showHidden: false,
        dateRange: { start: null, end: null },
        originFilter: null,
        imageBytes: imageQuery?.bytes ?? null,
      }),
    [text, imageQuery, boards, colors, favorites],
  );

  // Revoke each preview URL once replaced or unmounted.
  useEffect(() => {
    if (!imageQuery) return;
    return () => URL.revokeObjectURL(imageQuery.previewUrl);
  }, [imageQuery]);

  const lastQueryRef = useRef<Query | null>(null);
  useEffect(() => {
    let active = true;
    // Wait for typing to settle; deal at once on open and on reshuffle.
    const filtersChanged = lastQueryRef.current !== null && lastQueryRef.current !== query;
    lastQueryRef.current = query;
    const timer = setTimeout(
      () => {
        void runIpcTask({
          run: () => fetchPool(query),
          onSuccess: (page) => {
            if (!active) return;
            const ranked = !isPaginatedSearchQuery(query);
            const capped = ranked && page.images.length >= MAX_SESSION_IMAGES;
            setPool({
              query,
              deal,
              images: ranked
                ? [
                    ...shuffle(page.images.slice(0, TOP_MATCHES)),
                    ...shuffle(page.images.slice(TOP_MATCHES)),
                  ]
                : shuffle(page.images),
              matchLabel: capped ? `${MAX_SESSION_IMAGES}+` : String(page.total),
              failed: false,
            });
          },
          onError: (message) => {
            if (!active) return;
            toast.error(`Failed to load images: ${message}`);
            setPool({ query, deal, images: [], matchLabel: '0', failed: true });
          },
        });
      },
      filtersChanged ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, deal]);

  const loading = pool?.query !== query || pool.deal !== deal;
  const images = pool?.images ?? [];

  return {
    text,
    setText,
    imageQuery,
    setImageQuery,
    boards,
    setBoards,
    colors,
    setColors,
    favorites,
    setFavorites,
    count,
    setCount: (n: number) =>
      setCountState(Math.min(MAX_SESSION_IMAGES, Math.max(1, Math.round(n)))),
    intervalSec,
    setIntervalSec,
    loading,
    failed: !loading && !!pool?.failed,
    matchLabel: pool?.matchLabel ?? '0',
    available: images.length,
    notEnough: !loading && images.length < count,
    /** The images the next session shows, in order. */
    deck: images.slice(0, count),
    /** Draws a new sample, which also drops images deleted since the last one. */
    reshuffle: () => setDeal((current) => current + 1),
  };
}

export type ArtTimeSelection = ReturnType<typeof useArtTimeSelection>;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
