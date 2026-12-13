import { type OperationProgress, type SortieAPI } from 'shared';
import { invoke, invokeNone, invokeWithImageId, invokeWithOpId, subscribeEvent } from '../helpers';

export function createMaintenanceApi(): Pick<
  SortieAPI,
  | 'cancelOperation'
  | 'scanDuplicates'
  | 'dismissDuplicateGroup'
  | 'keepDuplicate'
  | 'deleteImage'
  | 'onHashProgress'
  | 'onScanProgress'
  | 'resetDatabase'
> {
  return {
    cancelOperation: (opId: string) => invokeWithOpId('cancelOperation', opId),
    scanDuplicates: (opId: string) => invokeWithOpId('scanDuplicates', opId),
    dismissDuplicateGroup: (groupId: string) => invoke('dismissDuplicateGroup', { groupId }),
    keepDuplicate: (groupId: string, keepId: number) =>
      invoke('keepDuplicate', { groupId, keepId }),
    deleteImage: (imageId: number) => invokeWithImageId('deleteImage', imageId),
    onHashProgress: (callback: (progress: OperationProgress) => void) =>
      subscribeEvent('hashProgress', callback),
    onScanProgress: (callback: (progress: OperationProgress) => void) =>
      subscribeEvent('scanProgress', callback),
    resetDatabase: () => invokeNone('resetDatabase'),
  };
}
