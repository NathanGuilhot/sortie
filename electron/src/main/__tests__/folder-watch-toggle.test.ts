import { expect, it, vi } from 'vitest';
import { IPC_INVOKE_CHANNELS } from 'shared';
import { createTestDb, seedFolder } from 'pipeline';
import { DatabaseFoldersService } from '../database/folders';
import { installInvokeDispatchers, type MainIpcContext } from '../ipc/context';
import { registerFolderHandlers } from '../ipc/folders';

const handlers = new Map<string, (event: unknown, args: unknown) => Promise<unknown>>();
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: never) => handlers.set(channel, fn) },
}));

it('the Watching / Paused switch saves the folder watched flag', async () => {
  const testDb = createTestDb();
  seedFolder(testDb, '/photos');
  const folders = new DatabaseFoldersService({
    requireDb: () => testDb.manager,
    addImage: vi.fn(),
    invalidateImageCache: vi.fn(),
  });
  installInvokeDispatchers(Promise.resolve());
  registerFolderHandlers({
    dbService: { folders },
    watcherService: { watchFolder: vi.fn(), stopWatching: vi.fn() },
  } as unknown as MainIpcContext);
  const toggle = (channel: string) => handlers.get(channel)!({}, { path: '/photos' });
  const watched = async () => Boolean((await folders.getFolders())[0].watched);

  await toggle(IPC_INVOKE_CHANNELS.unwatchFolder);
  expect(await watched()).toBe(false);
  await toggle(IPC_INVOKE_CHANNELS.watchFolder);
  expect(await watched()).toBe(true);

  testDb.close();
});
