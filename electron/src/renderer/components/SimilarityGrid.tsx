import { useEffect, useState, useRef, useMemo } from 'react';
import { Image } from 'shared';
import { fitMasonryLayout } from './masonry-layout';
import { MasonryImage } from './masonry-utils';

const GAP = 6;

interface SimilarityGridProps {
  images: Image[];
  onImageClick: (image: Image) => void;
  columns?: number;
}

// Fills its parent's height and shows only the images that fit, centered vertically.
export function SimilarityGrid({ images, onImageClick, columns = 2 }: SimilarityGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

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

  return (
    <div ref={containerRef} className="h-full flex items-center">
      <div style={{ position: 'relative', width: '100%', height: layout.totalHeight }}>
        {layout.items.map(({ image, position }) => (
          <MasonryImage
            key={image.id}
            image={image}
            position={position}
            columnWidth={position.width}
            onSelect={onImageClick}
          />
        ))}
      </div>
    </div>
  );
}
