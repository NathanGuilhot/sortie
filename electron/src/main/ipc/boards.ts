import { BrowserWindow, dialog, type SaveDialogOptions } from 'electron';
import { createDefaultArchiveName, ensureZipExtension, exportBoardZip } from '../boardExport';
import type { MainIpcContext } from './context';
import { handleInvoke, withOperation } from './context';
import { createThrottledEmitter } from './events';

export function registerBoardHandlers({ dbService }: MainIpcContext): void {
  handleInvoke('boardsList', async () => {
    return await dbService.boards.getBoards();
  });

  handleInvoke('boardsGetImages', async (_event, { boardId, limit, offset }) => {
    return await dbService.boards.getBoardImages(boardId, limit, offset);
  });

  handleInvoke('boardsReorder', async (_event, { boardId, orderedImageIds }) => {
    await dbService.boards.reorderBoardImages(boardId, orderedImageIds);
    return { success: true };
  });

  handleInvoke('boardsGetImageSuggestions', async (_event, { boardId, excludeIds }) => {
    return await dbService.boards.getBoardImageSuggestions(boardId, excludeIds);
  });

  handleInvoke('boardsAddImage', async (_event, { imageId, boardId }) => {
    await dbService.boards.addImageToBoard(imageId, boardId);
    return { success: true };
  });

  handleInvoke('boardsRemoveImage', async (_event, { imageId, boardId }) => {
    await dbService.boards.removeImageFromBoard(imageId, boardId);
    return { success: true };
  });

  handleInvoke('boardsCreate', async (_event, { name }) => {
    return await dbService.boards.createBoard(name);
  });

  handleInvoke('boardsRename', async (_event, { boardId, name }) => {
    await dbService.boards.renameBoard(boardId, name);
    return { success: true };
  });

  handleInvoke('boardsExportZip', async (event, { boardId, opId }) => {
    const board = await dbService.boards.getBoard(boardId);
    if (!board) {
      return {
        status: 'failed',
        failures: [{ fileName: 'Board', reason: 'Board not found' }],
      };
    }

    const snapshot = await dbService.boards.getBoardImages(boardId);
    if (snapshot.images.length === 0) {
      return {
        status: 'failed',
        failures: [{ fileName: board.name, reason: 'The board has no visible images' }],
      };
    }

    const options: SaveDialogOptions = {
      title: 'Export board',
      defaultPath: createDefaultArchiveName(board.name),
      filters: [{ name: 'ZIP archive', extensions: ['zip'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    };
    const window = BrowserWindow.fromWebContents(event.sender);
    const selection = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options);
    if (selection.canceled || !selection.filePath) return { status: 'dialog-cancelled' };
    const destinationPath = ensureZipExtension(selection.filePath);

    const emitter = createThrottledEmitter(event.sender, 'boardExportProgress');
    try {
      return await withOperation(opId, (signal) =>
        exportBoardZip({
          images: snapshot.images,
          destinationPath,
          signal,
          onProgress: (progress) => emitter.emit({ ...progress, opId }),
        }),
      );
    } finally {
      emitter.flush();
    }
  });

  handleInvoke('boardsDelete', async (_event, { boardId }) => {
    await dbService.boards.deleteBoard(boardId);
    return { success: true };
  });
}
