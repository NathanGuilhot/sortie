import { hasSearchText, parseSearchText, type OriginKind } from 'shared';
import { ORIGIN_KIND_LABELS } from '../originLabels';
import { useImageStore } from '../../stores/imageStore';
import { useUIStore, type OriginFilter } from '../../stores/uiStore';
import { TagInput } from '../TagInput';
import { PaletteSearchPicker } from '../PaletteSearchPicker';
import { FavoritesFilterToggle, FilterField, filterInputClass } from './FilterControls';
import { useSearchFilterData } from './useSearchFilterData';

function serializeOrigin(origin: OriginFilter): string {
  if (origin?.kind) return `kind:${origin.kind}`;
  if (origin?.domain) return `domain:${origin.domain}`;
  return '';
}

function parseOrigin(value: string): OriginFilter {
  if (value.startsWith('kind:')) return { kind: value.slice('kind:'.length) as OriginKind };
  if (value.startsWith('domain:')) return { domain: value.slice('domain:'.length) };
  return null;
}

export function SearchBarAdvancedFilters({ showDivider }: { showDivider: boolean }) {
  const {
    dateRange,
    folderFilter,
    originFilter,
    paletteFilters,
    recentlyAdded,
    searchQuery,
    setDateRange,
    setFolderFilter,
    setOriginFilter,
    setPaletteFilters,
    setRecentlyAdded,
    setShowFavoritesOnly,
    setShowHidden,
    setTagFilters,
    showFavoritesOnly,
    showHidden,
    tagFilters,
  } = useUIStore();
  const { folders, origins } = useSearchFilterData();
  const hasImageQuery = useImageStore((state) => state.activeImageQuery !== null);
  // Text and image searches rank by relevance, so the sort has no effect there.
  const sortIgnored = hasImageQuery || hasSearchText(parseSearchText(searchQuery));
  function handleDateChange(field: 'start' | 'end', value: string): void {
    const nextDate = value ? new Date(value) : null;
    setDateRange({
      ...dateRange,
      [field]: nextDate,
    });
  }

  return (
    <div className={`px-4 py-3 space-y-3 ${showDivider ? 'border-t border-gray-100' : ''}`}>
      {folders.length > 0 && (
        <FilterField label="Filter by folder">
          <select
            value={folderFilter ?? ''}
            onChange={(event) =>
              setFolderFilter(event.target.value ? Number(event.target.value) : null)
            }
            className={`w-full ${filterInputClass}`}
          >
            <option value="">All folders</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.folder_name} ({folder.image_count})
              </option>
            ))}
          </select>
        </FilterField>
      )}

      {(origins.kinds.length > 0 || origins.domains.length > 0) && (
        <FilterField label="Filter by source">
          <select
            value={serializeOrigin(originFilter)}
            onChange={(event) => setOriginFilter(parseOrigin(event.target.value))}
            className={`w-full ${filterInputClass}`}
          >
            <option value="">All sources</option>
            {origins.kinds.length > 0 && (
              <optgroup label="How it arrived">
                {origins.kinds.map(({ kind, count }) => (
                  <option key={kind} value={`kind:${kind}`}>
                    {ORIGIN_KIND_LABELS[kind]} ({count})
                  </option>
                ))}
              </optgroup>
            )}
            {origins.domains.length > 0 && (
              <optgroup label="Saved from">
                {origins.domains.map(({ domain, count }) => (
                  <option key={domain} value={`domain:${domain}`}>
                    {domain} ({count})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </FilterField>
      )}

      <FilterField label="Filter by board">
        <TagInput
          selectedTags={tagFilters}
          onChange={setTagFilters}
          placeholder="Add boards..."
          suggestionCategories={['user', 'ai']}
        />
      </FilterField>

      <FilterField label="Filter by color">
        <PaletteSearchPicker colors={paletteFilters} onChange={setPaletteFilters} />
      </FilterField>

      <FilterField label="Date range">
        <div className="flex gap-2">
          <input
            type="date"
            className={`flex-1 ${filterInputClass}`}
            value={dateRange.start ? dateRange.start.toISOString().split('T')[0] : ''}
            onChange={(event) => handleDateChange('start', event.target.value)}
          />
          <span className="text-gray-300 self-center text-xs">to</span>
          <input
            type="date"
            className={`flex-1 ${filterInputClass}`}
            value={dateRange.end ? dateRange.end.toISOString().split('T')[0] : ''}
            onChange={(event) => handleDateChange('end', event.target.value)}
          />
        </div>
      </FilterField>

      <div className="flex gap-4">
        <FavoritesFilterToggle checked={showFavoritesOnly} onChange={setShowFavoritesOnly} />
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 text-ink rounded border-gray-300"
            checked={showHidden}
            onChange={(event) => setShowHidden(event.target.checked)}
          />
          <span className="text-xs text-gray-600">Hidden images</span>
        </label>
        <label
          className={`flex items-center gap-1.5 cursor-pointer ${sortIgnored ? 'opacity-50' : ''}`}
        >
          <input
            type="checkbox"
            className="h-3.5 w-3.5 text-ink rounded border-gray-300"
            checked={recentlyAdded}
            onChange={(event) => setRecentlyAdded(event.target.checked)}
          />
          <span className="text-xs text-gray-600">Recently added first</span>
        </label>
      </div>
    </div>
  );
}
