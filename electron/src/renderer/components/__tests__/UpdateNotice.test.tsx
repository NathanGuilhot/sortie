import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettingKey, UpdateCheckResult } from 'shared';
import { UpdateNotice } from '../UpdateNotice';
import { useUpdateStore } from '../../stores/updateStore';

const DOWNLOAD_URL = 'https://example.test/Sortie-0.2.13-arm64.dmg';

function stubApi(
  settings: Partial<Record<AppSettingKey, string>>,
  result: UpdateCheckResult = {
    status: 'available',
    update: { version: '0.2.13', downloadUrl: DOWNLOAD_URL },
  },
) {
  const api = {
    settings: {
      get: vi.fn(async (key: AppSettingKey) => settings[key] ?? null),
      set: vi.fn(async () => ({ success: true })),
    },
    app: {
      checkForUpdate: vi.fn(async () => result),
      openExternal: vi.fn(async () => ({ success: true })),
    },
  };
  vi.stubGlobal('sortieAPI', api);
  return api;
}

describe('UpdateNotice', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useUpdateStore.setState({ update: null, noticeDismissed: false });
  });

  it('shows a newer version and downloads it', async () => {
    const api = stubApi({});
    render(<UpdateNotice />);

    await screen.findByText('Sortie 0.2.13 is available');
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));

    expect(api.app.openExternal).toHaveBeenCalledWith(DOWNLOAD_URL);
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();
  });

  it('remembers a skipped version', async () => {
    const api = stubApi({});
    render(<UpdateNotice />);

    await userEvent.click(await screen.findByRole('button', { name: 'Skip this version' }));

    expect(api.settings.set).toHaveBeenCalledWith('updates.skippedVersion', '0.2.13');
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();
  });

  it('hides on Later without remembering anything', async () => {
    const api = stubApi({});
    render(<UpdateNotice />);

    await userEvent.click(await screen.findByRole('button', { name: 'Later' }));

    expect(api.settings.set).not.toHaveBeenCalled();
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();
  });

  it('stays hidden for the skipped version', async () => {
    const api = stubApi({ 'updates.skippedVersion': '0.2.13' });
    render(<UpdateNotice />);

    await waitFor(() => expect(api.settings.get).toHaveBeenCalledWith('updates.skippedVersion'));
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();
  });

  it('does not check when automatic checks are off', async () => {
    const api = stubApi({ 'updates.autoCheck': 'false' });
    render(<UpdateNotice />);

    await waitFor(() => expect(api.settings.get).toHaveBeenCalledWith('updates.autoCheck'));
    expect(api.app.checkForUpdate).not.toHaveBeenCalled();
  });

  it('holds the notice back while hidden, and shows it again after', async () => {
    const api = stubApi({});
    const { rerender } = render(<UpdateNotice hidden />);

    await waitFor(() => expect(useUpdateStore.getState().update?.version).toBe('0.2.13'));
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();

    rerender(<UpdateNotice />);
    expect(screen.getByText('Sortie 0.2.13 is available')).toBeTruthy();
    expect(api.app.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('stays away once the update was seen in Settings', async () => {
    const api = stubApi({});
    useUpdateStore.setState({ noticeDismissed: true });
    render(<UpdateNotice />);

    await waitFor(() => expect(useUpdateStore.getState().update?.version).toBe('0.2.13'));
    expect(api.app.checkForUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Sortie 0.2.13 is available')).toBeNull();
  });

  it('stays up and says so when the browser could not open', async () => {
    const api = stubApi({});
    api.app.openExternal.mockResolvedValue({ success: false });
    render(<UpdateNotice />);

    await userEvent.click(await screen.findByRole('button', { name: 'Download' }));

    await screen.findByText("Couldn't open your browser. Try again.");
    expect(useUpdateStore.getState().update?.version).toBe('0.2.13');
  });
});
