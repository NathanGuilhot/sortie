import type { SortieAPI } from 'shared';
import { invoke, invokeNone, invokeWithTagId, subscribeEvent } from '../helpers';

export function createBoardApi(): Pick<SortieAPI, 'boards'> {
  return {
    boards: {
      list: () => invokeNone('boardsList'),
      getImages: (tagId: number, limit?: number, offset?: number) =>
        invoke('boardsGetImages', { tagId, limit, offset }),
      getImageSuggestions: (tagId: number, excludeIds?: number[]) =>
        invoke('boardsGetImageSuggestions', { tagId, excludeIds }),
      reorder: (tagId: number, orderedImageIds: number[]) =>
        invoke('boardsReorder', { tagId, orderedImageIds }),
      addImage: (imageId: number, tagId: number) => invoke('boardsAddImage', { imageId, tagId }),
      removeImage: (imageId: number, tagId: number) =>
        invoke('boardsRemoveImage', { imageId, tagId }),
      create: (name: string) => invoke('boardsCreate', { name }),
      rename: (tagId: number, name: string) => invoke('boardsRename', { tagId, name }),
      exportZip: (tagId: number, opId: string) => invoke('boardsExportZip', { tagId, opId }),
      onExportProgress: (callback) => subscribeEvent('boardExportProgress', callback),
      delete: (tagId: number) => invokeWithTagId('boardsDelete', tagId),
    },
  };
}
