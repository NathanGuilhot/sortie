import { useEffect, useState } from 'react';
import { useUpdateStore } from '../stores/updateStore';
import { XIcon } from './icons';

/** `hidden` keeps the launch check running but holds the notice back, e.g. while Settings shows the update. */
export function UpdateNotice({ hidden = false }: { hidden?: boolean }) {
  const update = useUpdateStore((s) => s.update);
  const setUpdate = useUpdateStore((s) => s.setUpdate);
  const dismissed = useUpdateStore((s) => s.noticeDismissed);
  const [openFailed, setOpenFailed] = useState(false);

  useEffect(() => {
    const check = async () => {
      const { settings, app } = window.sortieAPI;
      if ((await settings.get('updates.autoCheck')) === 'false') return;
      const result = await app.checkForUpdate();
      if (result.status !== 'available') return;
      if (result.update.version === (await settings.get('updates.skippedVersion'))) return;
      setUpdate(result.update);
    };
    check().catch((error: unknown) => console.warn('[updates] launch check failed:', error));
  }, [setUpdate]);

  if (!update || hidden || dismissed) return null;

  const download = async () => {
    const opened = await window.sortieAPI.app
      .openExternal(update.downloadUrl)
      .then((result) => result.success)
      .catch(() => false);
    if (opened) setUpdate(null);
    else setOpenFailed(true);
  };

  const skip = () => {
    void window.sortieAPI.settings.set('updates.skippedVersion', update.version);
    setUpdate(null);
  };

  return (
    <div
      role="status"
      className="fixed bottom-14 left-20 z-[110] px-4 py-3 bg-white border border-gray-200/60 rounded-xl shadow-xl shadow-black/10 text-ink text-sm flex items-center gap-3 animate-fade-in"
    >
      <span
        aria-hidden="true"
        className={`w-2 h-2 rounded-full shrink-0 ${openFailed ? 'bg-red-500' : 'bg-lavender'}`}
      />
      <span>
        {openFailed
          ? "Couldn't open your browser. Try again."
          : `Sortie ${update.version} is available`}
      </span>
      <button
        type="button"
        onClick={() => void download()}
        className="px-3 py-1 bg-ink text-white rounded-lg font-medium hover:bg-ink/90 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        Download
      </button>
      <button
        type="button"
        onClick={skip}
        className="rounded-lg text-ink/60 hover:text-ink cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        Skip this version
      </button>
      <button
        type="button"
        onClick={() => setUpdate(null)}
        className="w-6 h-6 flex items-center justify-center rounded-lg cursor-pointer text-ink/40 hover:text-ink hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
        aria-label="Later"
      >
        <XIcon />
      </button>
    </div>
  );
}
