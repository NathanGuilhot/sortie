import type { Board, Image, ImagePage } from '../types';
import { IPC_CHANNELS } from '../ipc-channels';
import type { BoardExportProgress } from './events';

export interface BoardExportFailure {
  fileName: string;
  reason: string;
}

export type BoardExportResult =
  | { status: 'saved'; filePath: string }
  | { status: 'dialog-cancelled' }
  | { status: 'cancelled' }
  | { status: 'failed'; failures: BoardExportFailure[] };

export interface BoardsApi {
  boards: {
    list: () => Promise<Board[]>;
    getImages: (boardId: number, limit?: number, offset?: number) => Promise<ImagePage<Image>>;
    getImageSuggestions: (boardId: number, excludeIds?: number[]) => Promise<Image[]>;
    reorder: (boardId: number, orderedImageIds: number[]) => Promise<{ success: boolean }>;
    addImage: (imageId: number, boardId: number) => Promise<{ success: boolean }>;
    removeImage: (imageId: number, boardId: number) => Promise<{ success: boolean }>;
    create: (name: string) => Promise<Board>;
    rename: (boardId: number, name: string) => Promise<{ success: boolean }>;
    exportZip: (boardId: number, opId: string) => Promise<BoardExportResult>;
    onExportProgress: (callback: (progress: BoardExportProgress) => void) => () => void;
    delete: (boardId: number) => Promise<{ success: boolean }>;
  };
}

export const boardInvokeChannels = {
  boardsList: IPC_CHANNELS.boards.list,
  boardsGetImages: IPC_CHANNELS.boards.getImages,
  boardsGetImageSuggestions: IPC_CHANNELS.boards.getImageSuggestions,
  boardsReorder: IPC_CHANNELS.boards.reorder,
  boardsAddImage: IPC_CHANNELS.boards.addImage,
  boardsRemoveImage: IPC_CHANNELS.boards.removeImage,
  boardsCreate: IPC_CHANNELS.boards.create,
  boardsRename: IPC_CHANNELS.boards.rename,
  boardsExportZip: IPC_CHANNELS.boards.exportZip,
  boardsDelete: IPC_CHANNELS.boards.delete,
} as const;

export interface BoardInvokeArgsByKey {
  boardsList: undefined;
  boardsGetImages: { boardId: number; limit?: number; offset?: number };
  boardsGetImageSuggestions: { boardId: number; excludeIds?: number[] };
  boardsReorder: { boardId: number; orderedImageIds: number[] };
  boardsAddImage: { imageId: number; boardId: number };
  boardsRemoveImage: { imageId: number; boardId: number };
  boardsCreate: { name: string };
  boardsRename: { boardId: number; name: string };
  boardsExportZip: { boardId: number; opId: string };
  boardsDelete: { boardId: number };
}

export interface BoardInvokeResultByKey {
  boardsList: Board[];
  boardsGetImages: ImagePage<Image>;
  boardsGetImageSuggestions: Image[];
  boardsReorder: { success: boolean };
  boardsAddImage: { success: boolean };
  boardsRemoveImage: { success: boolean };
  boardsCreate: Board;
  boardsRename: { success: boolean };
  boardsExportZip: BoardExportResult;
  boardsDelete: { success: boolean };
}
