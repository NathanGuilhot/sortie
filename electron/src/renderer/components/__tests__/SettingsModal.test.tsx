import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettingKey, UpdateCheckResult } from 'shared';
import { version as bundledVersion } from '../../../../../package.json';
import { SettingsModal } from '../SettingsModal';
import { useUpdateStore } from '../../stores/updateStore';

type SettingsGet = (key: AppSettingKey) => Promise<string | null>;

function stubApi({
  settings = {},
  get,
  set,
  saved = true,
  itch = false,
  version = async () => '0.2.12',
  check = { status: 'up-to-date' },
  opened = true,
  reset = async () => ({ success: true }),
}: {
  settings?: Partial<Record<AppSettingKey, string>>;
  get?: SettingsGet;
  set?: (key: AppSettingKey, value: string) => Promise<{ success: boolean }>;
  saved?: boolean;
  itch?: boolean;
  version?: () => Promise<string>;
  check?: UpdateCheckResult;
  opened?: boolean;
  reset?: () => Promise<{ success: boolean }>;
} = {}) {
  const api = {
    settings: {
      get: vi.fn(get ?? (async (key: AppSettingKey) => settings[key] ?? null)),
      set: vi.fn(set ?? (async () => ({ success: saved }))),
    },
    app: {
      getVersion: vi.fn(version),
      isItchInstall: vi.fn(async () => itch),
      checkForUpdate: vi.fn(async () => check),
      openExternal: vi.fn(async () => ({ success: opened })),
    },
    resetDatabase: vi.fn(reset),
  };
  vi.stubGlobal('sortieAPI', api);
  return api;
}

const AVAILABLE: UpdateCheckResult = {
  status: 'available',
  update: { version: '0.3.0', downloadUrl: 'https://x.test/a' },
};

describe('SettingsModal', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useUpdateStore.setState({ update: null, noticeDismissed: false });
  });

  it('opens focused, with saved values from the first frame, and saves switches', async () => {
    const api = stubApi({ settings: { 'updates.autoCheck': 'false' } });
    render(<SettingsModal onClose={() => {}} />);

    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(document.activeElement).toBe(dialog);
    // Never shown "on" while loading: the saved "off" is there when the dialog first renders.
    const autoCheck = screen.getByRole('switch', { name: 'Check for updates automatically' });
    expect(autoCheck.getAttribute('aria-checked')).toBe('false');

    const warning = screen.getByRole('switch', { name: 'Warn before overwriting an image' });
    await userEvent.click(screen.getByText('Warn before overwriting an image'));
    expect(api.settings.set).toHaveBeenCalledWith('imageEditing.showWarning', 'false');
    expect(warning.getAttribute('aria-checked')).toBe('false');
  });

  it('shows pending switches and no update controls when reads are slow', async () => {
    stubApi({ get: () => new Promise(() => {}) });
    render(<SettingsModal onClose={() => {}} />);

    const warning = await screen.findByRole('switch', { name: 'Warn before overwriting an image' });
    expect(warning.getAttribute('aria-busy')).toBe('true');
    expect(warning.getAttribute('aria-checked')).toBe('false');
    expect(warning.hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Check now' })).toBeNull();
  });

  it('says which setting failed to load and falls back for the version', async () => {
    stubApi({
      get: async (key) => {
        if (key === 'imageEditing.showWarning') throw new Error('read failed');
        return null;
      },
      version: async () => {
        throw new Error('no version');
      },
    });
    render(<SettingsModal onClose={() => {}} />);

    await screen.findByText(/Couldn't load this setting\./);
    expect(screen.getByText(bundledVersion)).toBeTruthy();
    const warning = screen.getByRole('switch', { name: 'Warn before overwriting an image' });
    expect(warning.hasAttribute('disabled')).toBe(true);
    const autoCheck = screen.getByRole('switch', { name: 'Check for updates automatically' });
    expect(autoCheck.hasAttribute('disabled')).toBe(false);
  });

  it('retries a setting that failed to load', async () => {
    let fail = true;
    const api = stubApi({
      get: async (key) => {
        if (key === 'imageEditing.showWarning' && fail) throw new Error('read failed');
        return key === 'imageEditing.showWarning' ? 'false' : null;
      },
    });
    render(<SettingsModal onClose={() => {}} />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    const warning = screen.getByRole('switch', { name: 'Warn before overwriting an image' });
    const describedBy = warning.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(describedBy.map((id) => document.getElementById(id)?.textContent)).toContain(
      "Couldn't load this setting. Retry",
    );

    fail = false;
    await userEvent.click(retry);
    await waitFor(() => expect(warning.hasAttribute('disabled')).toBe(false));
    expect(warning.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText(/Couldn't load this setting/)).toBeNull();
    expect(api.settings.get).toHaveBeenCalledTimes(3);
  });

  it('puts a switch back and says so when saving fails', async () => {
    stubApi({ saved: false });
    render(<SettingsModal onClose={() => {}} />);

    const warning = await screen.findByRole('switch', { name: 'Warn before overwriting an image' });
    await userEvent.click(warning);

    await screen.findByText("Couldn't save this change. Try again.");
    expect(warning.getAttribute('aria-checked')).toBe('true');
  });

  it('ignores an older failed save once a newer change went through', async () => {
    const pending: Array<(result: { success: boolean }) => void> = [];
    stubApi({ set: () => new Promise((resolve) => pending.push(resolve)) });
    render(<SettingsModal onClose={() => {}} />);

    const warning = await screen.findByRole('switch', { name: 'Warn before overwriting an image' });
    await userEvent.click(warning); // -> off
    await userEvent.click(warning); // -> on
    await act(async () => pending[1]({ success: true }));
    await act(async () => pending[0]({ success: false }));

    expect(warning.getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText("Couldn't save this change. Try again.")).toBeNull();
  });

  it('opens a found update, and only claims it opened when it did', async () => {
    const api = stubApi({ check: AVAILABLE, opened: false });
    render(<SettingsModal onClose={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Check now' }));
    await screen.findByText('Sortie 0.3.0 is available.');
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));

    await screen.findByText("Couldn't open your browser. Try again.");
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
    expect(useUpdateStore.getState().update?.version).toBe('0.3.0');

    api.app.openExternal.mockResolvedValue({ success: true });
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    await screen.findByText('Opened the download link in your browser.');
    expect(useUpdateStore.getState().update).toBeNull();
  });

  it('keeps the corner notice away after the update was seen in Settings', async () => {
    stubApi({ check: AVAILABLE });
    const { unmount } = render(<SettingsModal onClose={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Check now' }));
    await screen.findByText('Sortie 0.3.0 is available.');
    unmount();

    expect(useUpdateStore.getState().noticeDismissed).toBe(true);
  });

  it('has no update controls on an itch install, from the first frame', async () => {
    const api = stubApi({ itch: true });
    render(<SettingsModal onClose={() => {}} />);

    await screen.findByText('This copy updates through the itch app.');
    expect(screen.queryByRole('button', { name: 'Check now' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Check for updates automatically' })).toBeNull();
    expect(api.app.checkForUpdate).not.toHaveBeenCalled();
  });

  it('confirms an erase with Cancel focused, and Escape backs out before closing', async () => {
    const onClose = vi.fn();
    stubApi();
    render(<SettingsModal onClose={onClose} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Erase…' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText(/reloads on its welcome screen/)).toBeTruthy();

    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Erase…' }));

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not erase on a double-click or a click right after the confirmation opens', async () => {
    const api = stubApi({ reset: () => new Promise(() => {}) });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    render(<SettingsModal onClose={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Erase…' }));
    const confirm = screen.getByRole('button', { name: 'Erase library' });

    // The tail of the click that opened the confirmation.
    now.mockReturnValue(1_150);
    fireEvent.click(confirm, { detail: 1 });
    // The second click of a double-click, even if it comes late.
    now.mockReturnValue(1_900);
    fireEvent.click(confirm, { detail: 2 });
    expect(api.resetDatabase).not.toHaveBeenCalled();

    fireEvent.click(confirm, { detail: 1 });
    expect(api.resetDatabase).toHaveBeenCalledTimes(1);
  });

  it('keeps backend text out of a failed erase and lets the user retry', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = stubApi({
      reset: async () => {
        throw new Error(
          "Error invoking remote method 'reset-database': Error: SQLITE_BUSY: database is locked",
        );
      },
    });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    render(<SettingsModal onClose={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Erase…' }));
    now.mockReturnValue(2_000);
    await userEvent.click(screen.getByRole('button', { name: 'Erase library' }));

    await screen.findByText("Couldn't erase the library. Try again.");
    expect(screen.queryByText(/SQLITE_BUSY/)).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      '[settings] reset failed:',
      'SQLITE_BUSY: database is locked',
    );
    expect(api.resetDatabase).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Erase library' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  });
});
