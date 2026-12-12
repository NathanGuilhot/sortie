import { useEffect, useState } from 'react';
import type { OcrBlock, OcrTextRange } from 'shared';
import { OcrTextLayer } from './OcrTextLayer';

interface Props {
  imageId: number;
  /** Size of the image box the overlay covers, in px; it fills its positioned parent. */
  width: number;
  height: number;
  /** Text matched by the current search, highlighted over the image. */
  highlights?: OcrTextRange[];
}

export function OcrOverlay({ imageId, width, height, highlights }: Props) {
  const [blocks, setBlocks] = useState<OcrBlock[]>([]);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setBlocks([]);
    });

    window.sortieAPI.ocr
      .ensure(imageId)
      .then((res) => {
        if (cancelled) return;
        if (!res.available) {
          setAvailable(false);
          return;
        }
        setAvailable(true);
        if (res.state.status === 'done' || res.state.status === 'empty') {
          setBlocks(res.state.blocks);
        }
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });

    const unsubscribe = window.sortieAPI.ocr.onUpdated((payload) => {
      if (cancelled) return;
      if (payload.imageId !== imageId) return;
      setBlocks(payload.blocks);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [imageId]);

  if (available === false) return null;

  return (
    <div className="pointer-events-none absolute inset-0" data-ocr-overlay>
      <OcrTextLayer
        blocks={blocks}
        width={width}
        height={height}
        highlights={highlights}
        interactive
      />
    </div>
  );
}
