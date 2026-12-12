import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export interface Size {
  width: number;
  height: number;
}

/** Display scale (1 = actual pixels) and offset of the image centre from the stage centre. */
interface View {
  scale: number;
  x: number;
  y: number;
}

interface Point {
  x: number;
  y: number;
}

/** Gap kept around the image when it is fitted to the stage. */
const FIT_PADDING_PX = 16;
const MIN_MAX_SCALE = 8;
const MAX_SCREEN_FILLS = 4;
const SCALE_EPSILON = 0.001;

/** Scale that shows the whole image without enlarging it. */
export function fitScale(natural: Size, stage: Size): number {
  return Math.min(fillScale(natural, stage), 1);
}

/** Scale that makes the whole image as large as the stage allows. */
function fillScale(natural: Size, stage: Size): number {
  return Math.min(
    Math.max(stage.width - 2 * FIT_PADDING_PX, 1) / natural.width,
    Math.max(stage.height - 2 * FIT_PADDING_PX, 1) / natural.height,
  );
}

function maxScale(natural: Size, stage: Size): number {
  return Math.max(MIN_MAX_SCALE, MAX_SCREEN_FILLS * fillScale(natural, stage));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Keeps an image larger than the stage covering it, and centres one that is smaller. */
export function clampView(view: View, natural: Size, stage: Size): View {
  const slackX = Math.max(0, (natural.width * view.scale - stage.width) / 2);
  const slackY = Math.max(0, (natural.height * view.scale - stage.height) / 2);
  return {
    scale: view.scale,
    x: clamp(view.x, -slackX, slackX),
    y: clamp(view.y, -slackY, slackY),
  };
}

/** Rescales the view while the image point under `anchor` (relative to the stage centre) stays put. */
export function zoomAt(
  view: View,
  nextScale: number,
  anchor: Point,
  natural: Size,
  stage: Size,
): View {
  const scale = clamp(nextScale, fitScale(natural, stage), maxScale(natural, stage));
  const ratio = scale / view.scale;
  return clampView(
    {
      scale,
      x: anchor.x - (anchor.x - view.x) * ratio,
      y: anchor.y - (anchor.y - view.y) * ratio,
    },
    natural,
    stage,
  );
}

/** Where a double-click zooms to from the fitted view. */
export function toggleTargetScale(natural: Size, stage: Size): number {
  const fit = fitScale(natural, stage);
  // A large image goes to actual pixels; a small one (pixel art, low-res) fills the stage.
  return fit < 1 ? Math.max(1, 2 * fit) : Math.max(fillScale(natural, stage), 2);
}

interface Geometry {
  natural: Size;
  stage: Size;
  key: string;
  overflowing: boolean;
}

/**
 * Zoom and pan for the viewer's image. The view is fitted to the stage until the
 * user zooms, and goes back to fitted whenever `resetKey` changes.
 */
export function useViewerZoom(
  stageRef: RefObject<HTMLElement | null>,
  natural: Size | null,
  resetKey: string,
) {
  const [stage, setStage] = useState<Size | null>(null);
  const [zoom, setZoom] = useState<{ key: string; view: View } | null>(null);
  const geometryRef = useRef<Geometry | null>(null);
  const [zoomKey, setZoomKey] = useState(resetKey);
  if (zoomKey !== resetKey) {
    // Another image starts fitted.
    setZoomKey(resetKey);
    setZoom(null);
  }

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const update = () => setStage({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [stageRef]);

  const ready =
    natural && stage && natural.width > 0 && natural.height > 0 ? { natural, stage } : null;
  const fit = ready ? fitScale(ready.natural, ready.stage) : 1;
  // A window enlarged past the zoom level shows the image fitted again.
  const zoomedView =
    ready && zoom?.key === resetKey && zoom.view.scale > fit + SCALE_EPSILON
      ? clampView(zoom.view, ready.natural, ready.stage)
      : null;
  const view: View = zoomedView ?? { scale: fit, x: 0, y: 0 };
  const overflowing =
    !!ready &&
    (ready.natural.width * view.scale > ready.stage.width ||
      ready.natural.height * view.scale > ready.stage.height);

  useEffect(() => {
    geometryRef.current = ready ? { ...ready, key: resetKey, overflowing } : null;
  });

  /** Applies a change to the current view; returning null or a fitted scale goes back to fit. */
  const change = useCallback(
    (next: (current: View, geometry: Geometry, isZoomed: boolean) => View | null) => {
      setZoom((previous) => {
        const geometry = geometryRef.current;
        if (!geometry) return previous;
        const { natural, stage, key } = geometry;
        const fit = fitScale(natural, stage);
        // The geometry is only updated after render: a zoom kept for another image is ignored.
        const isZoomed = previous?.key === key;
        const current = isZoomed
          ? clampView(previous.view, natural, stage)
          : { scale: fit, x: 0, y: 0 };
        const result = next(current, geometry, isZoomed);
        if (!result || result.scale <= fit + SCALE_EPSILON) return null;
        return { key, view: result };
      });
    },
    [],
  );

  const zoomBy = useCallback(
    (factor: number, anchor: Point = { x: 0, y: 0 }) =>
      change((current, { natural, stage }) =>
        zoomAt(current, current.scale * factor, anchor, natural, stage),
      ),
    [change],
  );

  const toggle = useCallback(
    (anchor: Point) =>
      change((current, { natural, stage }, isZoomed) =>
        isZoomed
          ? null
          : zoomAt(current, toggleTargetScale(natural, stage), anchor, natural, stage),
      ),
    [change],
  );

  const panBy = useCallback(
    (dx: number, dy: number) =>
      change((current, { natural, stage }) =>
        clampView({ ...current, x: current.x + dx, y: current.y + dy }, natural, stage),
      ),
    [change],
  );

  const reset = useCallback(() => setZoom(null), []);

  /** Turns a client coordinate into one relative to the stage centre. */
  const anchorFromClient = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
    },
    [stageRef],
  );

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        // A trackpad pinch arrives as a wheel event with ctrlKey set.
        event.preventDefault();
        const delta = clamp(event.deltaY, -50, 50);
        zoomBy(Math.exp(-delta * 0.01), anchorFromClient(event.clientX, event.clientY));
      } else if (geometryRef.current?.overflowing) {
        // Scrolling pans a zoomed image instead of swiping through history.
        event.preventDefault();
        panBy(-event.deltaX, -event.deltaY);
      }
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [stageRef, zoomBy, panBy, anchorFromClient]);

  return {
    fit,
    view,
    zoomed: zoomedView !== null,
    overflowing,
    zoomBy,
    toggle,
    panBy,
    reset,
    anchorFromClient,
  };
}
