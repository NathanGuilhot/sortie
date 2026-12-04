import { useEffect, useRef } from 'react';
import { SearchBar } from '../components/SearchBar';
import { RefreshControl } from '../components/RefreshControl';
import { MasonryGrid } from '../components/MasonryGrid';
import { ImageViewerModal } from '../components/ImageViewerModal';
import { AddFromWebPill } from '../components/AddFromWebPill';
import { SearchHint, WebImportHint } from '../components/OnboardingHints';
import { useImageStore } from '../stores/imageStore';
import { useUIStore } from '../stores/uiStore';
import { useGalleryQuery } from '../search/useGalleryQuery';
import { focusSearch, scrollGalleryToTop } from '../search/galleryCommands';

export function GalleryScreen() {
  const images = useImageStore((s) => s.images);
  const loading = useImageStore((s) => s.loading);
  const error = useImageStore((s) => s.error);
  const hasMore = useImageStore((s) => s.hasMore);
  const loadMore = useImageStore((s) => s.loadMore);
  const openImageViewer = useImageStore((s) => s.openImageViewer);
  const clearFilters = useUIStore((s) => s.clearFilters);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useGalleryQuery(scrollContainerRef);

  useEffect(() => {
    return () => clearFilters();
  }, [clearFilters]);

  useEffect(() => focusSearch.register(() => searchInputRef.current?.focus()), []);
  useEffect(
    () =>
      scrollGalleryToTop.register(() =>
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
      ),
    [],
  );

  return (
    <>
      <SearchBar inputRef={searchInputRef} />
      <RefreshControl scrollContainerRef={scrollContainerRef} />
      <main className="flex-1 overflow-hidden">
        <div ref={scrollContainerRef} className="h-full overflow-y-auto pt-16 pb-10">
          <MasonryGrid
            images={images}
            scrollContainerRef={scrollContainerRef}
            onSelect={openImageViewer}
            loading={loading}
            error={error}
            hasMore={hasMore}
            loadMore={loadMore}
          />
        </div>
        <ImageViewerModal />
        <AddFromWebPill />
        <SearchHint />
        <WebImportHint />
      </main>
    </>
  );
}
