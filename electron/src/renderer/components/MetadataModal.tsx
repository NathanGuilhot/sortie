import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Image, SearchResult } from 'shared';
import { MetadataEditor } from './MetadataEditor';
import { SimilarityGrid } from './SimilarityGrid';
import { OcrOverlay } from './OcrOverlay';
import { useImageStore } from '../stores/imageStore';
import { toast } from '../stores/toastStore';
import { ChevronLeftIcon, EditIcon, InfoIcon, XIcon } from './icons';
import { buildSortieFileUrl } from './sortieImageUrl';
import { useImageDragOut } from './useImageDragOut';
import { ImageCropEditor } from './ImageCropEditor';
import { useViewerZoom, type Size } from './useViewerZoom';

const WHEEL_SWIPE_THRESHOLD_PX = 45;
const WHEEL_SWIPE_IDLE_RESET_MS = 160;
const ZOOM_KEY_STEP = 1.5;

// Keeps a click from focusing the button, so the viewer's shortcuts keep working.
const keepFocus = { onMouseDown: (event: React.MouseEvent) => event.preventDefault() };

interface MetadataModalProps {
  image: Image;
  onClose: () => void;
  onNavigate: (image: Image) => void;
  onBack: () => void;
  onForward: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onSimilarImageClick?: (image: Image) => void;
  images?: Image[];
}

export function MetadataModal({
  image,
  onClose,
  onNavigate,
  onBack,
  onForward,
  canGoBack,
  canGoForward,
  onSimilarImageClick,
  images: imagesProp,
}: MetadataModalProps) {
  const storeImages = useImageStore((s) => s.images);
  const ocrHighlights = useImageStore(
    (s) => s.images.find((candidate) => candidate.id === image.id)?.ocrMatch?.ranges,
  );
  const images = imagesProp ?? storeImages;
  const [showMetadata, setShowMetadata] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editEligibility, setEditEligibility] = useState<{
    editable: boolean;
    reason: string | null;
  }>({ editable: false, reason: 'Checking whether this image can be edited…' });
  const replaceImage = useImageStore((s) => s.replaceImage);
  const imageSrc = buildSortieFileUrl(image.file_path, image.file_mtime_ms);
  // Natural size of the last image that loaded. The box keeps it while the next
  // image loads, so the old one fades out in place.
  const [loaded, setLoaded] = useState<(Size & { src: string }) | null>(null);
  const imageLoaded = loaded?.src === imageSrc;
  const [similarImages, setSimilarImages] = useState<SearchResult[]>([]);
  const modalRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);
  const cache = useRef(new Map<number, SearchResult[]>());
  const wheelSwipeConsumedRef = useRef(false);
  const wheelSwipeResetRef = useRef<number | null>(null);
  // The browser fires click on the common ancestor of press and release, so a
  // text selection released on the backdrop would otherwise close the modal.
  const pressedBackdropRef = useRef(false);
  const { dragProps } = useImageDragOut(image);
  const zoom = useViewerZoom(stageRef, loaded, imageSrc);
  const { zoomBy, reset: resetZoom } = zoom;
  const fitted = loaded && { width: loaded.width * zoom.fit, height: loaded.height * zoom.fit };

  // Reset edit state when image changes
  /* eslint-disable react-hooks/set-state-in-effect -- intentional reset on prop change */
  useEffect(() => {
    setEditing(false);
    void window.sortieAPI
      .getImageEditEligibility(image.id)
      .then(setEditEligibility)
      .catch(() =>
        setEditEligibility({
          editable: false,
          reason: 'Could not check whether this image is editable.',
        }),
      );
  }, [image.id]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Fetch similar images
  useEffect(() => {
    const cached = cache.current.get(image.id);
    if (cached) {
      setSimilarImages(cached);
      return;
    }

    let cancelled = false;
    setSimilarImages([]);

    window.sortieAPI
      .findSimilarImages(image.id, 40)
      .then((results: SearchResult[]) => {
        if (cancelled) return;
        cache.current.set(image.id, results);
        // Cap cache size
        if (cache.current.size > 50) {
          const first = cache.current.keys().next().value;
          if (first !== undefined) cache.current.delete(first);
        }
        setSimilarImages(results);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        toast.error(`Failed to load similar images: ${message}`);
      });

    return () => {
      cancelled = true;
    };
  }, [image.id]);

  // Split into left/right (interleaved so both sides have equally similar images)
  const leftImages = useMemo(() => similarImages.filter((_, i) => i % 2 === 0), [similarImages]);
  const rightImages = useMemo(() => similarImages.filter((_, i) => i % 2 !== 0), [similarImages]);
  const handleSimilarImageClick = onSimilarImageClick ?? onNavigate;
  const historyButtonClass =
    'w-9 h-9 flex items-center justify-center rounded-full transition-colors';
  const disabledHistoryButtonClass = 'text-white/25 cursor-default';
  const enabledHistoryButtonClass = 'text-white/60 hover:text-white hover:bg-white/10';

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (editing) return;
      const target = e.target as HTMLElement;
      const tag = target.tagName;
      if (
        target.isContentEditable ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'BUTTON' ||
        tag === 'A'
      ) {
        return;
      }

      // Cmd/Ctrl with these keys zoom the whole app from the View menu.
      const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey;

      switch (e.key) {
        case 'Escape':
          if (showMetadata) setShowMetadata(false);
          else onClose();
          break;
        case 'ArrowLeft': {
          e.preventDefault();
          const idx = images.findIndex((img) => img.id === image.id);
          if (idx > 0) onNavigate(images[idx - 1]);
          break;
        }
        case 'ArrowRight': {
          e.preventDefault();
          const idx = images.findIndex((img) => img.id === image.id);
          if (idx >= 0 && idx < images.length - 1) onNavigate(images[idx + 1]);
          break;
        }
        case 'Backspace':
          e.preventDefault();
          if (canGoBack) {
            onBack();
          }
          break;
        case 'Enter':
          if (canGoForward) {
            e.preventDefault();
            onForward();
          }
          break;
        case 'i':
          setShowMetadata((prev) => !prev);
          break;
        case '=':
        case '+':
          if (plainKey) zoomBy(ZOOM_KEY_STEP);
          break;
        case '-':
          if (plainKey) zoomBy(1 / ZOOM_KEY_STEP);
          break;
        case '0':
          if (plainKey) resetZoom();
          break;
      }
    },
    [
      editing,
      showMetadata,
      onClose,
      onNavigate,
      onBack,
      onForward,
      canGoBack,
      canGoForward,
      images,
      image.id,
      zoomBy,
      resetZoom,
    ],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const backdropCloseProps = {
    onPointerDown: (event: React.PointerEvent) => {
      pressedBackdropRef.current = event.target === event.currentTarget;
    },
    onClick: () => {
      if (pressedBackdropRef.current) onClose();
    },
  };

  useEffect(() => {
    const element = modalRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      // The image stage already used this wheel to zoom or pan.
      if (event.defaultPrevented) return;
      // A sideways drift while scrolling the details must not change image.
      if ((event.target as Element).closest('[data-details]')) return;
      if (Math.abs(event.deltaX) < WHEEL_SWIPE_THRESHOLD_PX) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;

      event.preventDefault();

      if (wheelSwipeResetRef.current) {
        window.clearTimeout(wheelSwipeResetRef.current);
      }
      wheelSwipeResetRef.current = window.setTimeout(() => {
        wheelSwipeConsumedRef.current = false;
      }, WHEEL_SWIPE_IDLE_RESET_MS);

      if (wheelSwipeConsumedRef.current) return;

      if (event.deltaX < 0 && canGoBack) {
        wheelSwipeConsumedRef.current = true;
        onBack();
      } else if (event.deltaX > 0 && canGoForward) {
        wheelSwipeConsumedRef.current = true;
        onForward();
      }
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', handleWheel);
      if (wheelSwipeResetRef.current) {
        window.clearTimeout(wheelSwipeResetRef.current);
        wheelSwipeResetRef.current = null;
      }
    };
  }, [canGoBack, canGoForward, onBack, onForward]);

  // Edit, details and close: over the image, or in the details header when it is open.
  const renderActions = (onLight: boolean) => {
    const idle = onLight
      ? 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
      : 'text-white/60 hover:text-white hover:bg-white/10';
    const active = onLight ? 'bg-gray-100 text-gray-700' : 'bg-white/20 text-white';
    const disabled = onLight ? 'text-gray-200' : 'text-white/20';
    return (
      <div className="flex items-center gap-2 pointer-events-auto">
        <button
          {...keepFocus}
          onClick={() => {
            setShowMetadata(false);
            setEditing(true);
          }}
          disabled={!editEligibility.editable}
          className={`${historyButtonClass} ${
            editEligibility.editable ? idle : `${disabled} cursor-not-allowed`
          }`}
          title={
            editEligibility.editable
              ? 'Edit image'
              : (editEligibility.reason ?? 'Image cannot be edited')
          }
          aria-label="Edit image"
        >
          <EditIcon className="w-5 h-5" />
        </button>
        <button
          {...keepFocus}
          onClick={() => setShowMetadata((prev) => !prev)}
          className={`${historyButtonClass} ${showMetadata ? active : idle}`}
          title={showMetadata ? 'Hide details (i)' : 'Show details (i)'}
        >
          <InfoIcon />
        </button>
        <button
          {...keepFocus}
          onClick={onClose}
          className={`${historyButtonClass} ${idle}`}
          title="Close (Esc)"
        >
          <XIcon className="w-5 h-5" />
        </button>
      </div>
    );
  };

  return (
    <div ref={modalRef} className="fixed inset-0 z-50 animate-fade-in">
      {/* Dark backdrop */}
      <div className="absolute inset-0 bg-black/90" {...backdropCloseProps} />

      {/* Top bar: floats over the sidebars so the image can use the full height */}
      <div className="absolute top-0 left-0 right-0 h-14 flex items-center justify-between px-6 z-10 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            {...keepFocus}
            onClick={onBack}
            disabled={!canGoBack}
            className={`${historyButtonClass} ${
              canGoBack ? enabledHistoryButtonClass : disabledHistoryButtonClass
            }`}
            title="Back (Backspace)"
            aria-label="Back in image history"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <button
            {...keepFocus}
            onClick={onForward}
            disabled={!canGoForward}
            className={`${historyButtonClass} ${
              canGoForward ? enabledHistoryButtonClass : disabledHistoryButtonClass
            }`}
            title="Forward (Enter)"
            aria-label="Forward in image history"
          >
            <ChevronLeftIcon className="w-5 h-5 rotate-180" />
          </button>
        </div>
        {!showMetadata && renderActions(false)}
      </div>

      {/* Three-panel layout */}
      <div className="absolute inset-0 flex">
        {/* Left sidebar: similar images */}
        <div
          className="w-[200px] flex-shrink-0 overflow-hidden px-2 pb-2 pt-14"
          onClick={(e) => e.stopPropagation()}
        >
          <SimilarityGrid images={leftImages} onImageClick={handleSimilarImageClick} columns={2} />
        </div>

        {/* Center image: fitted by default; pinch, Cmd+scroll, double-click or +/- zoom */}
        <div
          ref={stageRef}
          // clip, not hidden: a hidden box can still be scrolled (e.g. focusing an
          // OCR link), which would shift the zoomed image out of step with the pan.
          className="flex-1 relative min-w-0 h-full overflow-clip"
          {...backdropCloseProps}
        >
          {/*
            The image and its OCR text are laid out once at the fitted size and
            zoomed with a transform, so a text selection moves with the image.
          */}
          <div
            className="absolute"
            onPointerDown={(event) => {
              // Text keeps its own selection; the rest of a zoomed image pans.
              if (!zoom.overflowing || event.button !== 0) return;
              if ((event.target as Element).closest('[data-ocr-block]')) return;
              // Stops a drag from the image starting a text selection.
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              panRef.current = {
                pointerId: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                startX: event.clientX,
                startY: event.clientY,
              };
            }}
            onPointerMove={(event) => {
              const pan = panRef.current;
              if (!pan || pan.pointerId !== event.pointerId) return;
              if (!(event.buttons & 1)) {
                panRef.current = null;
                return;
              }
              zoom.panBy(event.clientX - pan.x, event.clientY - pan.y);
              panRef.current = { ...pan, x: event.clientX, y: event.clientY };
            }}
            onPointerUp={(event) => {
              const pan = panRef.current;
              panRef.current = null;
              if (!pan || pan.pointerId !== event.pointerId) return;
              // A click without a drag clears the selection, as it does unzoomed.
              const distance =
                Math.abs(event.clientX - pan.startX) + Math.abs(event.clientY - pan.startY);
              if (distance <= 3) window.getSelection()?.removeAllRanges();
            }}
            // On the wrapper: while panning, pointer capture sends clicks here, not to the img.
            onDoubleClick={(event) => {
              if ((event.target as Element).closest('[data-ocr-block]')) return;
              zoom.toggle(zoom.anchorFromClient(event.clientX, event.clientY));
            }}
            onPointerCancel={() => (panRef.current = null)}
            style={
              fitted
                ? {
                    ...fitted,
                    left: '50%',
                    top: '50%',
                    transform: `translate(calc(-50% + ${zoom.view.x}px), calc(-50% + ${zoom.view.y}px)) scale(${zoom.view.scale / zoom.fit})`,
                  }
                : undefined
            }
          >
            <img
              src={imageSrc}
              alt={image.file_name}
              className={`block w-full h-full transition-opacity duration-200 ${
                imageLoaded ? 'opacity-100' : 'opacity-0'
              } ${zoom.overflowing ? 'cursor-grab active:cursor-grabbing' : ''}`}
              // Enlarged pixels stay sharp, so pixel art and close-ups are not blurred.
              style={{ imageRendering: zoom.view.scale >= 2 ? 'pixelated' : 'auto' }}
              onLoad={(event) =>
                setLoaded({
                  src: imageSrc,
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              // A zoomed image is dragged to pan; drag-out works from the fitted view.
              {...(zoom.overflowing ? { draggable: false } : dragProps)}
            />
            {fitted && imageLoaded && (
              <OcrOverlay
                imageId={image.id}
                width={fitted.width}
                height={fitted.height}
                highlights={ocrHighlights}
              />
            )}
          </div>
          {zoom.zoomed && (
            <button
              onClick={zoom.reset}
              className="absolute bottom-4 left-1/2 -translate-x-1/2 h-8 px-3 rounded-full bg-black/60 text-white/70 text-xs tabular-nums hover:text-white transition-colors"
              title="Fit to screen (0)"
            >
              {Math.round(zoom.view.scale * 100)}%
            </button>
          )}
        </div>

        {/* Right sidebar: similar images */}
        <div
          className="w-[200px] flex-shrink-0 overflow-hidden px-2 pb-2 pt-14"
          onClick={(e) => e.stopPropagation()}
        >
          <SimilarityGrid images={rightImages} onImageClick={handleSimilarImageClick} columns={2} />
        </div>

        {/*
          Details: full height over the right similar images, so the image never
          moves. It holds the viewer's controls, so there is one header and one X.
        */}
        {showMetadata && (
          <div
            data-details
            className="absolute inset-y-0 right-0 z-20 w-96 bg-white shadow-2xl overflow-y-auto"
            style={{ overscrollBehavior: 'contain' }}
            onClick={(e) => e.stopPropagation()}
          >
            <MetadataEditor image={image} toolbar={renderActions(true)} />
          </div>
        )}
      </div>
      {editing && (
        <ImageCropEditor
          image={image}
          onCancel={() => setEditing(false)}
          onApplied={(updated) => {
            replaceImage(updated);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
