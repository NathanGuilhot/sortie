import { useCallback, useEffect, useState } from 'react';
import { Image } from 'shared';
import { useImageStore } from '../stores/imageStore';
import { isGif } from './gif-utils';
import { GifBadge } from './gif';
import { SparkleIcon, RefreshIcon, XIcon } from './icons';
import { buildSortieFileUrl, buildSortieThumbUrl } from './sortieImageUrl';

const THUMB_SIZE = 96;
const THUMB_FETCH_WIDTH = 200;

interface BoardSuggestionsRowProps {
  boardId: number;
  excludeIds: number[];
  onAdd?: () => void;
}

export function BoardSuggestionsRow({ boardId, excludeIds, onAdd }: BoardSuggestionsRowProps) {
  const addToBoard = useImageStore((s) => s.addToBoard);
  const [suggestions, setSuggestions] = useState<Image[]>([]);
  const [loading, setLoading] = useState(true);
  const [exhausted, setExhausted] = useState(false);

  // Appends the next best matches; the search leaves out `shownIds` as well as
  // board and dismissed images, so an empty result means nothing is left.
  const fetchSuggestions = useCallback(
    async (shownIds: number[]) => {
      setLoading(true);
      try {
        const results = await window.sortieAPI.boards.getImageSuggestions(boardId, shownIds);
        // Dedupe: StrictMode runs the first fetch twice in dev, and both append.
        setSuggestions((prev) => {
          const seen = new Set(prev.map((img) => img.id));
          return [...prev, ...results.filter((img) => !seen.has(img.id))];
        });
        setExhausted(results.length === 0);
      } finally {
        setLoading(false);
      }
    },
    [boardId],
  );

  useEffect(() => {
    if (!Number.isFinite(boardId)) return;
    void fetchSuggestions([]);
  }, [boardId, fetchSuggestions]);

  const visible = suggestions.filter((img) => !excludeIds.includes(img.id));

  const handleAdd = async (image: Image) => {
    onAdd?.();
    setSuggestions((prev) => prev.filter((img) => img.id !== image.id));
    await addToBoard(image.id, boardId);
  };

  const handleDismiss = async (imageId: number) => {
    setSuggestions((prev) => prev.filter((img) => img.id !== imageId));
    await window.sortieAPI.dismissSuggestion(imageId, boardId);
  };

  if (!loading && exhausted && visible.length === 0) return null;

  return (
    <div className="mt-8 border-t border-gray-200 pt-5">
      <label className="flex items-center gap-1.5 text-xs font-medium text-gray-500 mb-2.5">
        <SparkleIcon className="w-3.5 h-3.5" />
        Suggested to add
      </label>
      <div className="overflow-x-auto pb-2">
        <div className="flex gap-2">
          {loading && visible.length === 0
            ? Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
                  className="flex-shrink-0 rounded-md bg-gray-100 animate-pulse"
                />
              ))
            : visible.map((image) => {
                const gif = isGif(image);
                const src = gif
                  ? buildSortieFileUrl(image.file_path)
                  : buildSortieThumbUrl(image.file_path, THUMB_FETCH_WIDTH, image.file_mtime_ms);
                return (
                  <div
                    key={image.id}
                    style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
                    className="group relative flex-shrink-0 rounded-md overflow-hidden bg-gray-100 cursor-pointer"
                    onClick={() => void handleAdd(image)}
                    title={`Add ${image.file_name} to board`}
                  >
                    <img
                      src={src}
                      alt={image.file_name}
                      draggable={false}
                      style={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                    {gif && <GifBadge corner="bottom-right" />}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDismiss(image.id);
                      }}
                      className="absolute top-1 right-1 w-5 h-5 flex items-center justify-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/80"
                      title="Dismiss suggestion"
                      aria-label="Dismiss suggestion"
                    >
                      <XIcon className="w-2.5 h-2.5" />
                    </button>
                  </div>
                );
              })}
          {!exhausted && !(loading && visible.length === 0) && (
            <button
              onClick={() => void fetchSuggestions(suggestions.map((img) => img.id))}
              disabled={loading}
              style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
              className="flex-shrink-0 flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 text-xs text-gray-500 transition-colors hover:border-gray-400 hover:text-gray-700 disabled:cursor-default"
              title="Find more suggestions"
            >
              <RefreshIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              More
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
