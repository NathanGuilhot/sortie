import { useState } from 'react';
import type { SearchResult } from 'shared';
import { TagInput } from '../components/TagInput';
import { PaletteSearchPicker } from '../components/PaletteSearchPicker';
import { PrimaryButton, StatHeader } from '../components/screen';
import { RefreshIcon, SearchIcon, XIcon } from '../components/icons';
import { useReverseImageSearch } from '../components/searchBar/useReverseImageSearch';
import { IMAGE_SEARCH_DROP_ATTRIBUTE } from '../components/dropToSave';
import { useEmbedderStore } from '../stores/embedderStore';
import { buildSortieThumbUrl } from '../components/sortieImageUrl';
import {
  FavoritesFilterToggle,
  FilterField,
  filterInputClass,
} from '../components/searchBar/FilterControls';
import { useImageStore } from '../stores/imageStore';
import {
  COUNT_PRESETS,
  INTERVAL_PRESETS,
  MAX_SESSION_IMAGES,
  formatDuration,
  type ArtTimeSelection,
} from './useArtTimeSelection';

const DECK_CARD_SIZE = 240;

export function ArtTimeSetup({
  selection: s,
  onStart,
}: {
  selection: ArtTimeSelection;
  onStart: () => void;
}) {
  const sessionLength = Math.min(s.count, s.available);

  return (
    <div className="h-full flex pb-10">
      <aside className="w-[360px] shrink-0 h-full overflow-y-auto bg-white border-r border-gray-200 px-5 py-8 space-y-4">
        <div className="mb-2">
          <h1 className="text-2xl font-semibold text-ink">Art Time</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Make a timed drawing session from your gallery
          </p>
        </div>

        <FilterField label="Keywords">
          <KeywordInput selection={s} />
        </FilterField>
        <FilterField label="Filter by board">
          <TagInput
            selectedTags={s.boards}
            onChange={s.setBoards}
            placeholder="Add boards..."
            suggestionCategories={['user', 'ai']}
          />
        </FilterField>
        <FilterField label="Filter by color">
          <PaletteSearchPicker colors={s.colors} onChange={s.setColors} />
        </FilterField>
        <FavoritesFilterToggle checked={s.favorites} onChange={s.setFavorites} />

        <div className="border-t border-gray-100 pt-4 space-y-4">
          <FilterField label="Number of images">
            <CountPicker value={s.count} onChange={s.setCount} />
          </FilterField>
          <FilterField label="Time per image">
            <div className="flex flex-wrap gap-2">
              {INTERVAL_PRESETS.map((seconds) => (
                <Chip
                  key={seconds}
                  active={s.intervalSec === seconds}
                  onClick={() => s.setIntervalSec(seconds)}
                >
                  {formatDuration(seconds)}
                </Chip>
              ))}
            </div>
          </FilterField>
        </div>
      </aside>

      <section className="flex-1 h-full overflow-y-auto flex flex-wrap content-center items-center justify-center gap-x-20 gap-y-10 px-8 py-8">
        <div
          className={`flex flex-col items-center gap-6 transition-opacity ${s.loading ? 'opacity-50' : ''}`}
        >
          <Deck images={s.deck} />
          <button
            onClick={s.reshuffle}
            disabled={s.loading || s.available === 0}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshIcon className="w-4 h-4" />
            Shuffle
          </button>
        </div>

        <div className="w-64 space-y-4">
          <StatHeader
            stats={[
              {
                value: (
                  <span className={`tabular-nums ${s.notEnough ? 'text-red-600' : ''}`}>
                    {s.loading ? '…' : s.matchLabel}
                  </span>
                ),
                label: 'matching images',
              },
              {
                value: s.loading ? '…' : formatDuration(sessionLength * s.intervalSec),
                label: 'session length',
              },
            ]}
          />
          <StatusNote selection={s} />
          <PrimaryButton size="xl" onClick={onStart} disabled={s.loading || s.available === 0}>
            {s.notEnough && s.available > 0 ? `Start with ${s.available}` : 'Start'}
          </PrimaryButton>
        </div>
      </section>
    </div>
  );
}

/** Takes text, or an image dropped or pasted in, like the gallery search bar. */
function KeywordInput({ selection: s }: { selection: ArtTimeSelection }) {
  const embedderStatus = useEmbedderStore((state) => state.status);
  const {
    isDragActive,
    handleDragEnter,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handlePaste,
  } = useReverseImageSearch({
    embedderReady: embedderStatus.state === 'ready' || embedderStatus.state === 'idle',
    embedderWarming: embedderStatus.state === 'warming',
    setSearchQuery: s.setText,
    setActiveImageQuery: s.setImageQuery,
  });

  return (
    <div
      className="relative"
      {...IMAGE_SEARCH_DROP_ATTRIBUTE}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {s.imageQuery ? (
        <img
          src={s.imageQuery.previewUrl}
          alt="Query image"
          className="absolute left-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded object-cover"
        />
      ) : (
        <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      )}
      <input
        type="text"
        value={s.text}
        onChange={(e) => s.setText(e.target.value)}
        onPaste={handlePaste}
        disabled={!!s.imageQuery}
        placeholder={
          isDragActive
            ? 'Drop image to search similar…'
            : s.imageQuery
              ? 'Similar to image'
              : 'Search photos...'
        }
        className={`w-full pl-8 pr-8 ${filterInputClass}`}
      />
      {s.imageQuery && (
        <button
          onClick={() => s.setImageQuery(null)}
          title="Clear image search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <XIcon />
        </button>
      )}
    </div>
  );
}

function StatusNote({ selection: s }: { selection: ArtTimeSelection }) {
  if (s.loading || s.available > 0) return null;
  return (
    <p className="text-xs text-gray-500">
      {s.failed ? 'Images could not be loaded.' : 'No images match these filters.'}
    </p>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 text-xs rounded-full transition-colors ${
        active ? 'bg-ink text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
      }`}
    >
      {children}
    </button>
  );
}

function CountPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  // Keeps what the user types until blur, so the field can be cleared mid-edit.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {COUNT_PRESETS.map((n) => (
        <Chip key={n} active={value === n} onClick={() => onChange(n)}>
          {n}
        </Chip>
      ))}
      <input
        type="number"
        min={1}
        max={MAX_SESSION_IMAGES}
        aria-label="Number of images"
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft) onChange(Number(draft) || 1);
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className={`w-16 text-center ${filterInputClass}`}
      />
    </div>
  );
}

function Deck({ images }: { images: SearchResult[] }) {
  const thumbnailRevision = useImageStore((state) => state.thumbnailRevision);
  const thumbWidth = Math.ceil((DECK_CARD_SIZE * (window.devicePixelRatio || 1)) / 100) * 100;
  return (
    <div
      className={`relative ${images.length ? '' : 'rounded border-2 border-dashed border-gray-200'}`}
      style={{ width: DECK_CARD_SIZE, height: DECK_CARD_SIZE }}
    >
      {images
        .slice(0, 5)
        .map((image, depth) => (
          <img
            key={image.id}
            src={buildSortieThumbUrl(
              image.file_path,
              thumbWidth,
              `${image.file_mtime_ms ?? ''}-${thumbnailRevision}`,
            )}
            alt=""
            className="absolute inset-0 w-full h-full object-cover rounded bg-gray-100 shadow-lg shadow-black/10 ring-4 ring-white"
            style={{
              transform: `translate(${depth * 8}px, ${depth * -8}px) rotate(${depth ? (depth % 2 ? 3 : -2) : 0}deg)`,
            }}
          />
        ))
        .reverse()}
    </div>
  );
}
