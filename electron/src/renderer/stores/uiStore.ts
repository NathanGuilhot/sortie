import { create } from 'zustand';
import type { OriginKind } from 'shared';

export type OriginFilter = { kind?: OriginKind; domain?: string } | null;

interface UIStore {
  searchQuery: string;
  dateRange: { start: Date | null; end: Date | null };
  tagFilters: string[];
  showHidden: boolean;
  showFavoritesOnly: boolean;
  folderFilter: number | null;
  paletteFilters: string[];
  originFilter: OriginFilter;
  recentlyAdded: boolean;
  originDataRevision: number;
  /** Footer text set by the current screen, in place of the route's default copy. */
  footerStatus: string | null;
  setSearchQuery: (query: string) => void;
  setDateRange: (range: { start: Date | null; end: Date | null }) => void;
  setTagFilters: (tags: string[]) => void;
  setShowHidden: (show: boolean) => void;
  setShowFavoritesOnly: (show: boolean) => void;
  setFolderFilter: (folderId: number | null) => void;
  setPaletteFilters: (colors: string[]) => void;
  setOriginFilter: (origin: OriginFilter) => void;
  setRecentlyAdded: (recentlyAdded: boolean) => void;
  incrementOriginDataRevision: () => void;
  setFooterStatus: (status: string | null) => void;
  clearFilters: () => void;
}

export const useUIStore = create<UIStore>()((set) => ({
  searchQuery: '',
  dateRange: { start: null, end: null },
  tagFilters: [],
  showHidden: false,
  showFavoritesOnly: false,
  folderFilter: null,
  paletteFilters: [],
  originFilter: null,
  recentlyAdded: false,
  originDataRevision: 0,
  footerStatus: null,
  setSearchQuery: (query) => set({ searchQuery: query }),
  setDateRange: (range) => set({ dateRange: range }),
  setTagFilters: (tags) => set({ tagFilters: tags }),
  setShowHidden: (show) => set({ showHidden: show }),
  setShowFavoritesOnly: (show) => set({ showFavoritesOnly: show }),
  setFolderFilter: (folderId) => set({ folderFilter: folderId }),
  setPaletteFilters: (colors) => set({ paletteFilters: colors }),
  setOriginFilter: (origin) => set({ originFilter: origin }),
  setRecentlyAdded: (recentlyAdded) => set({ recentlyAdded }),
  incrementOriginDataRevision: () =>
    set((state) => ({ originDataRevision: state.originDataRevision + 1 })),
  setFooterStatus: (status) => set({ footerStatus: status }),
  clearFilters: () =>
    set({
      searchQuery: '',
      dateRange: { start: null, end: null },
      tagFilters: [],
      showHidden: false,
      showFavoritesOnly: false,
      folderFilter: null,
      paletteFilters: [],
      originFilter: null,
      recentlyAdded: false,
    }),
}));
