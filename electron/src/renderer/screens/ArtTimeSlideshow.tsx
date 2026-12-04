import { useEffect, useRef, useState } from 'react';
import type { SearchResult } from 'shared';
import { FlipHorizontalIcon, PauseIcon, PlayIcon } from '../components/icons';
import { buildSortieFileUrl } from '../components/sortieImageUrl';

export function ArtTimeSlideshow({
  images,
  intervalSec,
  onEnd,
}: {
  images: SearchResult[];
  intervalSec: number;
  /** Gets the images shown so far: all of them, or fewer when the user stops early. */
  onEnd: (shown: SearchResult[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dark, setDark] = useState(true);
  const [flip, setFlip] = useState({ x: false, y: false });
  const failedIds = useRef(new Set<number>());
  const image = images[index];

  const finish = (end: number) =>
    onEnd(images.slice(0, end).filter((shown) => !failedIds.current.has(shown.id)));
  const advance = () => {
    if (index + 1 >= images.length) return finish(images.length);
    setLoaded(false);
    setIndex(index + 1);
  };
  const stop = () => finish(index + 1);

  // Keep the screen awake for the whole session. The OS drops the lock when the
  // window hides, so take it again each time the window shows.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    const acquire = async () => {
      if (!navigator.wakeLock || document.visibilityState !== 'visible') return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (ended) await sentinel.release();
        else lock = sentinel;
      } catch {
        // Without the lock, the session still runs; the screen may just sleep.
      }
    };
    const onVisibilityChange = () => void acquire();
    onVisibilityChange();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void lock?.release();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
      // Cmd+K opens the gallery search, which would drop the session without its end grid.
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  const hover = dark
    ? 'text-white/60 hover:text-white hover:bg-white/10'
    : 'text-gray-600 hover:bg-gray-50';
  const track = dark ? 'bg-white/15' : 'bg-gray-200';
  const iconButton = (active: boolean) =>
    `w-9 h-9 flex items-center justify-center rounded-full transition-colors ${
      active ? (dark ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-900') : hover
    }`;
  const textButton = `flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm font-medium transition-colors ${
    dark ? 'border-white/15' : 'border-gray-200'
  } ${hover}`;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col animate-fade-in transition-colors ${dark ? 'bg-black' : 'bg-white'}`}
    >
      <div className="h-14 shrink-0 flex items-center justify-between px-6">
        <div className="flex items-center gap-1">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              onClick={() => setDark(value)}
              aria-pressed={dark === value}
              title={`${value ? 'Black' : 'White'} background`}
              className={iconButton(false)}
            >
              <span
                className={`w-4 h-4 rounded-full border ${
                  value ? 'bg-black border-white/30' : 'bg-white border-gray-300'
                } ${dark === value ? 'ring-2 ring-coral' : ''}`}
              />
            </button>
          ))}
          <div className={`w-px h-5 mx-2 ${track}`} />
          {(['x', 'y'] as const).map((axis) => (
            <button
              key={axis}
              onClick={() => setFlip((f) => ({ ...f, [axis]: !f[axis] }))}
              aria-pressed={flip[axis]}
              title={`Flip ${axis === 'x' ? 'horizontally' : 'vertically'}`}
              className={iconButton(flip[axis])}
            >
              <FlipHorizontalIcon className={`w-5 h-5 ${axis === 'y' ? 'rotate-90' : ''}`} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={advance} className={textButton}>
            Skip
          </button>
          <button onClick={stop} title="Stop session (Esc)" className={textButton}>
            Stop session
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center px-8 pb-4">
        <img
          key={image.id}
          src={buildSortieFileUrl(image.file_path, image.file_mtime_ms)}
          alt=""
          onLoad={() => setLoaded(true)}
          onError={() => {
            failedIds.current.add(image.id);
            advance();
          }}
          className="max-w-full max-h-full object-contain"
          style={{ transform: `scale(${flip.x ? -1 : 1}, ${flip.y ? -1 : 1})` }}
        />
      </div>

      <div className="shrink-0 flex flex-col items-center gap-3 pb-6">
        <button onClick={() => setPaused((value) => !value)} className={textButton}>
          {paused ? <PlayIcon className="w-4 h-4" /> : <PauseIcon className="w-4 h-4" />}
          {paused ? 'Resume' : 'Pause'}
        </button>
        <div className={`w-64 h-1 rounded-full overflow-hidden ${track}`}>
          {/* The timer starts once the image shows, so a slow load does not eat drawing time. */}
          <div
            key={image.id}
            data-testid="art-time-progress"
            onAnimationEnd={advance}
            className="h-full rounded-full bg-coral origin-left animate-progress-fill"
            style={{
              animationDuration: `${intervalSec}s`,
              animationPlayState: loaded && !paused ? 'running' : 'paused',
            }}
          />
        </div>
        <div className={`text-sm tabular-nums ${dark ? 'text-white/60' : 'text-gray-500'}`}>
          {index + 1}/{images.length}
        </div>
      </div>
    </div>
  );
}
