import type { SortieAPI } from 'shared';
import { invoke, invokeNone, invokeWithBoardId, subscribeEvent } from '../helpers';

export function createBoardApi(): Pick<SortieAPI, 'boards'> {
  return {
    boards: {
      list: () => invokeNone('boardsList'),
      getImages: (boardId: number, limit?: number, offset?: number) =>
        invoke('boardsGetImages', { boardId, limit, offset }),
      getImageSuggestions: (boardId: number, excludeIds?: number[]) =>
        invoke('boardsGetImageSuggestions', { boardId, excludeIds }),
      reorder: (boardId: number, orderedImageIds: number[]) =>
        invoke('boardsReorder', { boardId, orderedImageIds }),
      addImage: (imageId: number, boardId: number) =>
        invoke('boardsAddImage', { imageId, boardId }),
      removeImage: (imageId: number, boardId: number) =>
        invoke('boardsRemoveImage', { imageId, boardId }),
      create: (name: string) => invoke('boardsCreate', { name }),
      rename: (boardId: number, name: string) => invoke('boardsRename', { boardId, name }),
      exportZip: (boardId: number, opId: string) => invoke('boardsExportZip', { boardId, opId }),
      onExportProgress: (callback) => subscribeEvent('boardExportProgress', callback),
      delete: (boardId: number) => invokeWithBoardId('boardsDelete', boardId),
    },
  };
}
