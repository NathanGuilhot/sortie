import type { MainIpcContext } from './context';
import { handleInvoke } from './context';

export function registerExternalImportHandlers({ externalImportService }: MainIpcContext): void {
  handleInvoke('externalImportGetPendingBoardImport', async () => {
    return externalImportService.getPendingBoardImport();
  });

  handleInvoke('externalImportAddPendingImagesToBoard', async (_event, { jobId, boardId }) => {
    await externalImportService.addPendingImagesToBoard(jobId, boardId);
    return { success: true };
  });

  handleInvoke('externalImportDismissPendingBoardImport', async (_event, { jobId }) => {
    externalImportService.dismissPendingBoardImport(jobId);
    return { success: true };
  });

  handleInvoke('externalImportSaveDroppedFiles', async (_event, { paths, boardId }) => {
    await externalImportService.saveDroppedImages(paths, boardId);
    return { success: true };
  });
}
