import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { IPC_EVENT_CHANNELS } from 'shared';
import {
  collectImagePaths,
  ExternalImportService,
  normalizeExternalImportPath,
  parseExternalImportArgs,
} from '../externalImport';

describe('external import parsing', () => {
  it('parses explicit action args and paths', () => {
    expect(
      parseExternalImportArgs([
        '/Applications/Sortie.app/Contents/MacOS/Sortie',
        '--sortie-action=add-to-board',
        '/tmp/a.jpg',
        '/tmp/b.png',
      ]),
    ).toEqual({
      action: 'add-to-board',
      paths: ['/tmp/a.jpg', '/tmp/b.png'],
    });
  });

  it('parses cold-launch action args with paths containing spaces', () => {
    expect(
      parseExternalImportArgs([
        '/Applications/Sortie.app/Contents/MacOS/Sortie',
        '--sortie-action',
        'add-images-to-gallery',
        '/Users/nathanguilhot/Desktop/First Image.jpg',
        '/Users/nathanguilhot/Desktop/Second Image.png',
      ]),
    ).toEqual({
      action: 'add-images-to-gallery',
      paths: [
        '/Users/nathanguilhot/Desktop/First Image.jpg',
        '/Users/nathanguilhot/Desktop/Second Image.png',
      ],
    });
  });

  it('normalizes singular folder action alias', () => {
    expect(
      parseExternalImportArgs([
        'Sortie.exe',
        '--sortie-action',
        'add-folder-to-gallery',
        'C:\\Photos',
      ]),
    ).toEqual({
      action: 'add-folders-to-gallery',
      paths: ['C:\\Photos'],
    });
  });

  it('parses protocol invocations', () => {
    expect(
      parseExternalImportArgs([
        'sortie://external-import?action=add-images-to-gallery&path=%2Ftmp%2Fa.jpg',
      ]),
    ).toEqual({
      action: 'add-images-to-gallery',
      paths: ['/tmp/a.jpg'],
    });
  });

  it('parses protocol invocations with spaces and multiple paths', () => {
    expect(
      parseExternalImportArgs([
        [
          'sortie://external-import?action=add-to-board',
          'path=/Users/nathanguilhot/Desktop/Screenshot%202026-05-08%20at%2015.59.15.png',
          'path=/Users/nathanguilhot/Desktop/Second%20Image.jpg',
        ].join('&'),
      ]),
    ).toEqual({
      action: 'add-to-board',
      paths: [
        '/Users/nathanguilhot/Desktop/Screenshot 2026-05-08 at 15.59.15.png',
        '/Users/nathanguilhot/Desktop/Second Image.jpg',
      ],
    });
  });

  it('normalizes file URLs with platform path semantics', () => {
    const filePath = path.join(os.tmpdir(), 'Sortie Import Test.jpg');
    expect(normalizeExternalImportPath(new URL(`file://${filePath}`).toString())).toBe(filePath);
  });
});

describe('external import file collection', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sortie-external-import-'));
    fs.mkdirSync(path.join(tmpDir, 'nested'));
    fs.writeFileSync(path.join(tmpDir, 'one.jpg'), 'jpg');
    fs.writeFileSync(path.join(tmpDir, 'two.txt'), 'txt');
    fs.writeFileSync(path.join(tmpDir, 'nested', 'three.png'), 'png');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('collects selected image files without expanding folders', async () => {
    const files = await collectImagePaths(
      [path.join(tmpDir, 'one.jpg'), path.join(tmpDir, 'nested')],
      false,
    );

    expect(files).toEqual([path.join(tmpDir, 'one.jpg')]);
  });

  it('collects nested image files when folders are allowed', async () => {
    const files = await collectImagePaths([tmpDir], true);

    expect(files.sort()).toEqual(
      [path.join(tmpDir, 'nested', 'three.png'), path.join(tmpDir, 'one.jpg')].sort(),
    );
  });
});

describe('ExternalImportService board imports', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sortie-external-import-service-'));
    fs.writeFileSync(path.join(tmpDir, 'valid.jpg'), 'jpg');
    fs.writeFileSync(path.join(tmpDir, 'broken.jpg'), 'jpg');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('preserves failed image count when completing a board import', async () => {
    const events: Array<{ channel: string; payload: unknown }> = [];
    const service = new ExternalImportService({
      dbService: {
        images: {
          addImage: async (filePath: string) => {
            if (filePath.endsWith('broken.jpg')) throw new Error('decode failed');
            return { imageId: 123, skipped: false };
          },
          invalidateImageCache: () => undefined,
        },
        boards: {
          addImagesToBoard: async () => undefined,
        },
      },
      watcherService: {},
      availabilityMonitor: {},
      getWindow: () =>
        ({
          isDestroyed: () => false,
          webContents: {
            isDestroyed: () => false,
            send: (channel: string, payload: unknown) => events.push({ channel, payload }),
          },
        }) as never,
    } as never);

    await service.run({
      action: 'add-to-board',
      paths: [path.join(tmpDir, 'valid.jpg'), path.join(tmpDir, 'broken.jpg')],
    });
    expect(events[0]).toMatchObject({
      channel: IPC_EVENT_CHANNELS.externalImportProgress,
      payload: {
        action: 'add-to-board',
        current: 0,
        total: 2,
        processed: 0,
        skipped: 0,
        failed: 0,
      },
    });

    const requestEvent = events.find(
      (event) => event.channel === IPC_EVENT_CHANNELS.externalImportBoardRequest,
    );
    const request = requestEvent?.payload as { jobId: string; failed: number } | undefined;

    expect(request?.failed).toBe(1);
    await service.addPendingImagesToBoard(request!.jobId, 7);

    expect(events.at(-1)).toMatchObject({
      channel: IPC_EVENT_CHANNELS.externalImportComplete,
      payload: { action: 'add-to-board', imported: 1, failed: 1 },
    });
  });
});

describe('ExternalImportService dropped images', () => {
  let tmpDir: string;
  let sourceDir: string;
  let importDir: string;
  let userDataDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sortie-drop-'));
    sourceDir = path.join(tmpDir, 'Desktop');
    importDir = path.join(tmpDir, 'Imports');
    userDataDir = path.join(tmpDir, 'userData');
    for (const dir of [sourceDir, importDir, path.join(userDataDir, 'drag-exports')]) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function createService(
    knownPaths: Record<string, number> = {},
    failIndexing = false,
    failBoard = false,
  ) {
    const events: Array<{ channel: string; payload: unknown }> = [];
    const added: string[] = [];
    const boardAdds: Array<{ imageIds: number[]; boardId: number }> = [];
    const service = new ExternalImportService({
      dbService: {
        images: {
          findVisibleImageId: (filePath: string) => knownPaths[filePath] ?? null,
          addImage: async (filePath: string) => {
            if (failIndexing) throw new Error('decode failed');
            added.push(filePath);
            return { imageId: 100 + added.length, skipped: false };
          },
          invalidateImageCache: () => undefined,
        },
        boards: {
          addImagesToBoard: async (imageIds: number[], boardId: number) => {
            if (failBoard) throw new Error('board is gone');
            boardAdds.push({ imageIds, boardId });
          },
        },
      },
      watcherService: {},
      availabilityMonitor: {},
      ensureImportFolder: async () => importDir,
      userDataPath: userDataDir,
      getWindow: () =>
        ({
          isDestroyed: () => false,
          webContents: {
            isDestroyed: () => false,
            send: (channel: string, payload: unknown) => events.push({ channel, payload }),
          },
        }) as never,
    } as never);
    const complete = () =>
      events.filter((event) => event.channel === IPC_EVENT_CHANNELS.externalImportComplete);
    return { service, added, boardAdds, complete };
  }

  it('copies dropped images into the import folder and leaves the source in place', async () => {
    const source = path.join(sourceDir, 'ref.jpg');
    fs.writeFileSync(source, 'one');
    fs.writeFileSync(path.join(importDir, 'ref.jpg'), 'an earlier import');
    fs.writeFileSync(path.join(sourceDir, 'notes.txt'), 'not an image');
    const { service, added, boardAdds, complete } = createService();

    await service.saveDroppedImages([source, path.join(sourceDir, 'notes.txt')], null);

    const copy = path.join(importDir, 'ref 2.jpg');
    expect(added).toEqual([copy]);
    expect(fs.readFileSync(copy, 'utf8')).toBe('one');
    expect(fs.existsSync(source)).toBe(true);
    expect(boardAdds).toEqual([]);
    expect(complete()).toHaveLength(1);
    expect(complete()[0].payload).toMatchObject({
      action: 'add-images-to-gallery',
      imported: 1,
      skipped: 0,
      failed: 0,
    });
  });

  it('reuses an image already in the gallery and adds every dropped image to the board', async () => {
    const known = path.join(sourceDir, 'known.png');
    const fresh = path.join(sourceDir, 'fresh.png');
    fs.writeFileSync(known, 'known');
    fs.writeFileSync(fresh, 'fresh');
    const { service, added, boardAdds, complete } = createService({ [known]: 7 });

    await service.saveDroppedImages([known, fresh], 3);

    expect(added).toEqual([path.join(importDir, 'fresh.png')]);
    expect(fs.existsSync(path.join(importDir, 'known.png'))).toBe(false);
    expect(boardAdds).toHaveLength(1);
    expect(boardAdds[0].boardId).toBe(3);
    expect([...boardAdds[0].imageIds].sort()).toEqual([101, 7]);
    expect(complete()[0].payload).toMatchObject({ action: 'add-to-board', imported: 2, failed: 0 });
  });

  it('still reports the gallery import when the board refuses the images', async () => {
    const source = path.join(sourceDir, 'ref.jpg');
    fs.writeFileSync(source, 'one');
    const { service, complete } = createService({}, false, true);

    await expect(service.saveDroppedImages([source], 9)).rejects.toThrow('board is gone');

    expect(complete()).toHaveLength(1);
    expect(complete()[0].payload).toMatchObject({
      action: 'add-images-to-gallery',
      imported: 1,
      failed: 0,
    });
  });

  it('copies identical files dropped together only once', async () => {
    const first = path.join(sourceDir, 'a.jpg');
    const second = path.join(sourceDir, 'a copy.jpg');
    fs.writeFileSync(first, 'same bytes');
    fs.writeFileSync(second, 'same bytes');
    const { service, added, complete } = createService();

    await service.saveDroppedImages([first, second], null);

    expect(added).toHaveLength(1);
    expect(fs.readdirSync(importDir)).toHaveLength(1);
    expect(complete()[0].payload).toMatchObject({ imported: 1, skipped: 1, failed: 0 });
  });

  it("ignores Sortie's own cache files handed back by a drag out of the app", async () => {
    const exported = path.join(userDataDir, 'drag-exports', 'abc', 'photo.jpg');
    fs.mkdirSync(path.dirname(exported), { recursive: true });
    fs.writeFileSync(exported, 'export');
    const { service, added, complete } = createService();

    await service.saveDroppedImages([exported], null);

    expect(added).toEqual([]);
    expect(fs.readdirSync(importDir)).toEqual([]);
    expect(complete()[0].payload).toMatchObject({ imported: 0, skipped: 0, failed: 0 });
  });

  it('removes the copy when indexing it fails', async () => {
    const source = path.join(sourceDir, 'broken.jpg');
    fs.writeFileSync(source, 'broken');
    const { service, complete } = createService({}, true);

    await service.saveDroppedImages([source], null);

    expect(fs.readdirSync(importDir)).toEqual([]);
    expect(complete()[0].payload).toMatchObject({ imported: 0, failed: 1 });
  });
});
