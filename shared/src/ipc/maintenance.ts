import type { DuplicateCleanupResult, DuplicateGroupUpdate, DuplicateScanResult } from '../types';
import { IPC_CHANNELS } from '../ipc-channels';
import type { OperationProgress } from './events';

export interface MaintenanceApi {
  cancelOperation: (opId: string) => Promise<{ cancelled: boolean }>;
  scanDuplicates: (opId: string) => Promise<DuplicateScanResult>;
  dismissDuplicateGroup: (groupId: string) => Promise<DuplicateGroupUpdate>;
  keepDuplicate: (groupId: string, keepId: number) => Promise<DuplicateCleanupResult>;
  deleteImage: (imageId: number) => Promise<{ success: boolean }>;
  onHashProgress: (callback: (progress: OperationProgress) => void) => () => void;
  onScanProgress: (callback: (progress: OperationProgress) => void) => () => void;
  resetDatabase: () => Promise<{ success: boolean }>;
}

export const maintenanceInvokeChannels = {
  cancelOperation: IPC_CHANNELS.cancelOperation,
  scanDuplicates: IPC_CHANNELS.scanDuplicates,
  dismissDuplicateGroup: IPC_CHANNELS.dismissDuplicateGroup,
  keepDuplicate: IPC_CHANNELS.keepDuplicate,
  deleteImage: IPC_CHANNELS.deleteImage,
  resetDatabase: IPC_CHANNELS.resetDatabase,
} as const;

export interface MaintenanceInvokeArgsByKey {
  cancelOperation: { opId: string };
  scanDuplicates: { opId: string };
  dismissDuplicateGroup: { groupId: string };
  keepDuplicate: { groupId: string; keepId: number };
  deleteImage: { imageId: number };
  resetDatabase: undefined;
}

export interface MaintenanceInvokeResultByKey {
  cancelOperation: { cancelled: boolean };
  scanDuplicates: DuplicateScanResult;
  dismissDuplicateGroup: DuplicateGroupUpdate;
  keepDuplicate: DuplicateCleanupResult;
  deleteImage: { success: boolean };
  resetDatabase: { success: boolean };
}
