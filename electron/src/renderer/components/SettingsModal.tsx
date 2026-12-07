import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { version as bundledVersion } from '../../../../package.json';
import { getIpcErrorMessage } from '../ipc';
import { useUpdateStore } from '../stores/updateStore';
import { Switch } from './Switch';
import { XIcon } from './icons';

type CheckState = 'idle' | 'checking' | 'up-to-date' | 'error' | 'opened' | 'open-failed';
type SwitchKey = 'imageEditing.showWarning' | 'updates.autoCheck';
const SWITCH_KEYS: SwitchKey[] = ['imageEditing.showWarning', 'updates.autoCheck'];

// Clicks on "Erase library" this soon after the confirmation opens are the tail of the click
// (or double-click) that opened it, not a decision.
const CONFIRM_GUARD_MS = 400;

const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2';
const BUTTON = `inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `${BUTTON} border border-gray-200 bg-white text-gray-700 enabled:hover:bg-gray-50`;
const PRIMARY_BUTTON = `${BUTTON} bg-ink text-white enabled:hover:bg-ink/90`;
// red-600 rather than red-500: red-500 is under 4.5:1 for 14px text, on white and under white.
const DANGER_SECONDARY_BUTTON = `${BUTTON} border border-gray-200 bg-white text-red-600 enabled:hover:bg-red-50`;
const DANGER_BUTTON = `${BUTTON} bg-red-600 text-white enabled:hover:bg-red-700 focus-visible:ring-red-600`;
// The Toaster's action button.
const TEXT_BUTTON = `rounded font-medium text-ink underline underline-offset-2 enabled:hover:no-underline cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

// Scrollbars are hidden app-wide: a soft shadow at the top/bottom edge shows there is more to
// scroll. The white "local" layers scroll with the content and cover the shadows at each end.
// Linear rather than radial, so the top shadow doesn't darken the middle of the header rule.
const SCROLL_SHADOWS: React.CSSProperties = {
  background: [
    'linear-gradient(#fff 30%, rgb(255 255 255 / 0)) top / 100% 40px no-repeat local',
    'linear-gradient(rgb(255 255 255 / 0), #fff 70%) bottom / 100% 40px no-repeat local',
    'linear-gradient(rgb(46 45 66 / 0.08), transparent) top / 100% 10px no-repeat scroll',
    'linear-gradient(transparent, rgb(46 45 66 / 0.14)) bottom / 100% 14px no-repeat scroll',
    '#fff',
  ].join(', '),
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex="0"]';

const readSwitch = (key: SwitchKey) =>
  window.sortieAPI.settings.get(key).then(
    (value) => value !== 'false',
    () => null,
  );

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [values, setValues] = useState<Record<SwitchKey, boolean | null>>({
    'imageEditing.showWarning': null,
    'updates.autoCheck': null,
  });
  const [loadFailed, setLoadFailed] = useState<SwitchKey[]>([]);
  const [retrying, setRetrying] = useState<SwitchKey | null>(null);
  const [isItch, setIsItch] = useState<boolean | null>(null);
  const [animateSwitches, setAnimateSwitches] = useState(false);
  const [saveError, setSaveError] = useState<SwitchKey | null>(null);
  const [version, setVersion] = useState('');
  const [checkState, setCheckState] = useState<CheckState>('idle');
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  const update = useUpdateStore((s) => s.update);
  const setUpdate = useUpdateStore((s) => s.setUpdate);

  const dialogRef = useRef<HTMLDivElement>(null);
  const resetTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelResetRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasConfirming = useRef(false);
  const saveRequests = useRef<Record<SwitchKey, number>>({
    'imageEditing.showWarning': 0,
    'updates.autoCheck': 0,
  });
  const ids = useId();

  useEffect(() => {
    const { app } = window.sortieAPI;
    void Promise.all([
      readSwitch('imageEditing.showWarning'),
      readSwitch('updates.autoCheck'),
      app.isItchInstall().catch(() => false),
      app.getVersion().catch(() => bundledVersion),
    ]).then(([showWarning, autoCheck, itch, appVersion]) => {
      setValues({ 'imageEditing.showWarning': showWarning, 'updates.autoCheck': autoCheck });
      setLoadFailed(SWITCH_KEYS.filter((_, i) => [showWarning, autoCheck][i] === null));
      setIsItch(itch);
      setVersion(appVersion);
    });
  }, []);

  // Switches jump straight to their saved value, then animate only for the user's own changes.
  const loaded = isItch !== null;
  useEffect(() => {
    if (!loaded) return;
    const frame = requestAnimationFrame(() => setAnimateSwitches(true));
    return () => cancelAnimationFrame(frame);
  }, [loaded]);

  // Remember what opened Settings and give focus back to it on close. Once the user has seen
  // an update here, the corner notice stays away for the rest of the session.
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      const { update: shown, dismissNotice } = useUpdateStore.getState();
      if (shown) dismissNotice();
      if (openerRef.current?.isConnected) openerRef.current.focus();
    };
  }, []);

  // Cancel is the safe default. The confirmation scrolls its own buttons into view.
  useEffect(() => {
    if (confirming) {
      cancelResetRef.current?.focus({ preventScroll: true });
    } else if (wasConfirming.current) {
      resetTriggerRef.current?.focus();
    }
    wasConfirming.current = confirming;
  }, [confirming]);

  // A failed reset leaves focus on a disabled button: bring it back to Cancel.
  useEffect(() => {
    if (!resetFailed) return;
    cancelResetRef.current?.focus({ preventScroll: true });
  }, [resetFailed]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (resetting) return;
        e.preventDefault();
        if (confirming) setConfirming(false);
        else onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = dialogRef.current.contains(active);
      if (e.shiftKey && (!inside || active === first || active === dialogRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, resetting, confirming]);

  const retryRead = async (key: SwitchKey) => {
    setRetrying(key);
    const value = await readSwitch(key);
    setRetrying(null);
    if (value === null) return;
    setValues((current) => ({ ...current, [key]: value }));
    setLoadFailed((current) => current.filter((k) => k !== key));
  };

  const toggle = async (key: SwitchKey, value: boolean) => {
    const request = ++saveRequests.current[key];
    setValues((current) => ({ ...current, [key]: value }));
    setSaveError(null);
    const saved = await window.sortieAPI.settings
      .set(key, String(value))
      .then((result) => result.success)
      .catch(() => false);
    // A newer change to the same switch wins; an older failure must not undo it.
    if (saved || request !== saveRequests.current[key]) return;
    setValues((current) => ({ ...current, [key]: !value }));
    setSaveError(key);
  };

  const checkNow = async () => {
    setCheckState('checking');
    try {
      const result = await window.sortieAPI.app.checkForUpdate();
      if (result.status === 'available') {
        setUpdate(result.update);
        setCheckState('idle');
      } else if (result.status === 'itch') {
        setIsItch(true);
        setCheckState('idle');
      } else {
        setCheckState(result.status);
      }
    } catch {
      setCheckState('error');
    }
  };

  const download = async () => {
    if (!update) return;
    const opened = await window.sortieAPI.app
      .openExternal(update.downloadUrl)
      .then((result) => result.success)
      .catch(() => false);
    if (opened) {
      setUpdate(null);
      setCheckState('opened');
    } else {
      setCheckState('open-failed');
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setResetFailed(false);
    try {
      await window.sortieAPI.resetDatabase();
      window.location.reload();
    } catch (e) {
      console.warn('[settings] reset failed:', getIpcErrorMessage(e));
      setResetFailed(true);
      setResetting(false);
    }
  };

  const titleId = `${ids}-title`;
  const versionId = `${ids}-version`;

  const switchRow = (key: SwitchKey, label: string, description: string) => {
    const id = `${ids}-${key}`;
    const messageId = `${id}-message`;
    const failedToLoad = loadFailed.includes(key);
    const message = failedToLoad ? (
      <Dot kind="error">
        Couldn't load this setting.{' '}
        <button
          type="button"
          onClick={() => void retryRead(key)}
          disabled={retrying === key}
          className={TEXT_BUTTON}
        >
          Retry
        </button>
      </Dot>
    ) : saveError === key ? (
      <Dot kind="error">Couldn't save this change. Try again.</Dot>
    ) : null;
    return (
      <SettingsRow
        title={<label htmlFor={id}>{label}</label>}
        description={description}
        descriptionId={`${id}-desc`}
        extra={
          <div id={messageId} role="status" className={STATUS_LINE}>
            {message}
          </div>
        }
      >
        <Switch
          id={id}
          aria-describedby={message ? `${id}-desc ${messageId}` : `${id}-desc`}
          checked={values[key]}
          animate={animateSwitches}
          onChange={(checked) => void toggle(key, checked)}
        />
      </SettingsRow>
    );
  };

  const updateStatus = (() => {
    if (update && checkState === 'open-failed') {
      return <Dot kind="error">Couldn't open your browser. Try again.</Dot>;
    }
    if (update) return <Dot kind="info">Sortie {update.version} is available.</Dot>;
    if (checkState === 'checking') return <span className="sr-only">Checking for updates</span>;
    if (checkState === 'up-to-date') return <Dot kind="success">You're on the latest version.</Dot>;
    if (checkState === 'error') {
      return <Dot kind="error">Couldn't check for updates. Try again later.</Dot>;
    }
    if (checkState === 'opened') return 'Opened the download link in your browser.';
    return null;
  })();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 backdrop-blur-sm px-6 pb-6 pt-[12vh] animate-fade-in motion-reduce:animate-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !resetting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={resetting || undefined}
        tabIndex={-1}
        className="flex w-full max-w-lg max-h-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl outline-none"
      >
        <header className="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={resetting}
            aria-label="Close settings"
            className={`-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors motion-reduce:transition-none enabled:hover:bg-gray-100 enabled:hover:text-gray-700 disabled:opacity-40 ${FOCUS_RING}`}
          >
            <XIcon strokeWidth={2.5} />
          </button>
        </header>

        <div
          className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5"
          style={SCROLL_SHADOWS}
        >
          <SettingsSection title="Editing">
            {switchRow(
              'imageEditing.showWarning',
              'Warn before overwriting an image',
              'Ask before a crop, rotation or flip replaces the original file.',
            )}
          </SettingsSection>

          <SettingsSection title="Updates">
            {/* Every version of this first row has the same height, so nothing below moves
                when the itch check resolves. */}
            {isItch === null ? (
              <SettingsRow
                title={<Placeholder className="w-56" />}
                description={<Placeholder className="w-72" />}
              />
            ) : isItch ? (
              <SettingsRow
                title="Installed with itch"
                description="This copy updates through the itch app."
              />
            ) : (
              switchRow(
                'updates.autoCheck',
                'Check for updates automatically',
                'Look for a new version each time Sortie starts.',
              )
            )}
            <SettingsRow
              title={
                <span id={versionId}>
                  Sortie version{' '}
                  <span className="ml-1 font-normal tabular-nums text-gray-500">
                    {version || '…'}
                  </span>
                </span>
              }
              extra={
                <div role="status" className={STATUS_LINE}>
                  {updateStatus}
                </div>
              }
            >
              {update ? (
                <button type="button" onClick={() => void download()} className={PRIMARY_BUTTON}>
                  Download
                </button>
              ) : isItch === false ? (
                <button
                  type="button"
                  onClick={() => void checkNow()}
                  disabled={checkState === 'checking'}
                  aria-describedby={versionId}
                  className={`${SECONDARY_BUTTON} min-w-[7rem]`}
                >
                  {checkState === 'checking' ? 'Checking…' : 'Check now'}
                </button>
              ) : null}
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Data">
            <SettingsRow
              title="Erase library"
              description={
                confirming ? undefined : 'Start fresh without touching your image files.'
              }
              extra={
                confirming && (
                  <EraseConfirmation
                    resetting={resetting}
                    failed={resetFailed}
                    cancelRef={cancelResetRef}
                    onCancel={() => setConfirming(false)}
                    onConfirm={() => void handleReset()}
                  />
                )
              }
            >
              {!confirming && (
                <button
                  ref={resetTriggerRef}
                  type="button"
                  onClick={() => {
                    setResetFailed(false);
                    setConfirming(true);
                  }}
                  className={DANGER_SECONDARY_BUTTON}
                >
                  Erase…
                </button>
              )}
            </SettingsRow>
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}

// A status line under a row's text: takes no room while empty.
const STATUS_LINE = 'mt-0.5 text-xs leading-5 text-gray-500 [text-wrap:pretty] empty:hidden';

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      {/* gray-400 (the MetadataEditor label colour) is under 3:1 on white, so gray-500. */}
      <h3 id={headingId} className="text-xs font-medium uppercase tracking-wider text-gray-500">
        {title}
      </h3>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

function SettingsRow({
  title,
  description,
  descriptionId,
  extra,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  descriptionId?: string;
  extra?: ReactNode;
  children?: ReactNode;
}) {
  // min-h fits a title and one line under it (20 + 2 + 20px), so a status line appearing
  // under a one-line title doesn't change the row's height.
  return (
    <div className="flex min-h-[2.625rem] flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-56">
        <div className="break-words text-sm font-medium text-ink">{title}</div>
        {description && (
          <div
            id={descriptionId}
            className="mt-0.5 break-words text-xs leading-5 text-gray-500 [text-wrap:pretty]"
          >
            {description}
          </div>
        )}
        {extra}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

/** The loading bars used across the app (gray, pulsing), sized to one line of text. */
function Placeholder({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2.5 max-w-full rounded bg-gray-100 align-middle animate-pulse motion-reduce:animate-none ${className}`}
    />
  );
}

const STATUS_DOT = {
  success: 'bg-mint',
  info: 'bg-lavender',
  error: 'bg-red-500',
} as const;

/** The status dot from the Toaster: every status and error in this modal uses it. */
function Dot({ kind, children }: { kind: keyof typeof STATUS_DOT; children: ReactNode }) {
  return (
    <span className="flex items-start gap-2">
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[kind]}`}
      />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

function EraseConfirmation({
  resetting,
  failed,
  cancelRef,
  onCancel,
  onConfirm,
}: {
  resetting: boolean;
  failed: boolean;
  cancelRef: React.RefObject<HTMLButtonElement>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const openedAt = useRef(0);
  const actionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  useEffect(() => {
    actionsRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [failed]);
  return (
    <div className="mt-1">
      <p className="text-sm leading-relaxed text-gray-700 [text-wrap:pretty]">
        This erases everything Sortie knows about your images, including tags, favorites, boards and
        watched folders, plus your settings and cached previews. Your image files stay on disk.
        Sortie then reloads on its welcome screen.{' '}
        <span className="font-medium text-ink">This can't be undone.</span>
      </p>
      <div role="alert" className="mt-2 text-sm text-gray-700 empty:hidden">
        {failed && <Dot kind="error">Couldn't erase the library. Try again.</Dot>}
      </div>
      {/* scroll-mb leaves some room under the buttons when they scroll into view. */}
      <div ref={actionsRef} className="mt-3 flex scroll-mb-3 flex-wrap justify-end gap-2">
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          disabled={resetting}
          className={SECONDARY_BUTTON}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={(e) => {
            // Ignore the second click of a double-click and clicks right after opening.
            if (e.detail > 1 || Date.now() - openedAt.current < CONFIRM_GUARD_MS) return;
            onConfirm();
          }}
          disabled={resetting}
          className={`${DANGER_BUTTON} min-w-[7.5rem]`}
        >
          {resetting ? 'Erasing…' : 'Erase library'}
        </button>
      </div>
    </div>
  );
}
