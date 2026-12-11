import { useEffect, useLayoutEffect, useState, useRef, useMemo } from 'react';
import { Image } from 'shared';
import { fitMasonryLayout } from './masonry-layout';
import { MasonryImage } from './masonry-utils';

const GAP = 6;
const REVEAL_TIMEOUT_MS = 200;

interface SimilarityGridProps {
  images: Image[];
  onImageClick: (image: Image) => void;
  columns?: number;
}

// Fills its parent's height and shows only the images that fit, centered vertically.
export function SimilarityGrid({ images, onImageClick, columns = 2 }: SimilarityGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => fitMasonryLayout(images, size.width, columns, GAP, size.height),
    [images, size, columns],
  );

  // Tiles loading one by one flicker on the dark viewer, so the grid stays
  // hidden until every thumbnail has loaded, then appears in one fade.
  const layoutKey = layout.items.map((item) => item.image.id).join(',');
  const revealed = revealedKey === layoutKey;

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (revealed || !grid) return;
    const imgs = Array.from(grid.querySelectorAll('img'));
    const reveal = () => setRevealedKey(layoutKey);
    if (imgs.every((img) => img.complete)) {
      // Before paint, so a grid already in cache shows without any fade.
      reveal();
      return;
    }
    const onSettle = () => {
      if (imgs.every((img) => img.complete)) reveal();
    };
    // load and error don't bubble, but capture listeners on an ancestor see them.
    grid.addEventListener('load', onSettle, true);
    grid.addEventListener('error', onSettle, true);
    const timer = window.setTimeout(reveal, REVEAL_TIMEOUT_MS);
    return () => {
      grid.removeEventListener('load', onSettle, true);
      grid.removeEventListener('error', onSettle, true);
      window.clearTimeout(timer);
    };
  }, [layoutKey, revealed]);

  return (
    <div ref={containerRef} className="h-full flex items-center">
      <div
        ref={gridRef}
        style={{
          position: 'relative',
          width: '100%',
          height: layout.totalHeight,
          opacity: revealed ? 1 : 0,
          transition: revealed ? 'opacity 0.15s ease-out' : undefined,
        }}
      >
        {layout.items.map(({ image, position }) => (
          <MasonryImage
            key={image.id}
            image={image}
            position={position}
            columnWidth={position.width}
            onSelect={onImageClick}
            fadeIn={false}
          />
        ))}
      </div>
    </div>
  );
}
