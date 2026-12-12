import type { DragEvent } from 'react';
import { create } from 'zustand';
import { showIpcError } from '../ipc';

/** Marks an element whose own drop handler takes images (the search bars). */
export const IMAGE_SEARCH_DROP_ATTRIBUTE = { 'data-image-search-drop': '' };

/** Marks an element where dropped images also go onto that board. */
export function boardDropAttribute(boardId: number) {
  return { 'data-drop-board-id': String(boardId) };
}

interface DropToSaveState {
  active: boolean;
  boardId: number | null;
}

export const useDropToSaveStore = create<DropToSaveState>()(() => ({
  active: false,
  boardId: null,
}));

export function hasFiles(event: { dataTransfer: DataTransfer | null }): boolean {
  return !!event.dataTransfer?.types.includes('Files');
}

/** The board a drop on `target` goes to, or undefined when a search bar takes it. */
function readDropTarget(target: EventTarget): { boardId: number | null } | undefined {
  const element = target instanceof Element ? target : null;
  if (element?.closest('[data-image-search-drop]')) return undefined;
  const board = element?.closest<HTMLElement>('[data-drop-board-id]');
  return { boardId: board ? Number(board.dataset.dropBoardId) : null };
}

let dragDepth = 0;
// Dragging an image out of Sortie is an OS file drag too, and passes over this window first.
let draggingOut = false;

export function endDropToSave(): void {
  dragDepth = 0;
  draggingOut = false;
  useDropToSaveStore.setState({ active: false, boardId: null });
}

/** Keeps a drag of Sortie's own image from saving it again until that drag ends. */
export function markImageDragOut(): void {
  draggingOut = true;
  // No mousedown reaches the window while a drag is still running.
  window.addEventListener('mousedown', endDropToSave, { once: true });
}

/** Handlers for the app shell that save images dropped from outside Sortie. */
export const dropToSaveHandlers = {
  onDragEnter(event: DragEvent) {
    if (hasFiles(event)) dragDepth += 1;
  },

  onDragOver(event: DragEvent) {
    if (!hasFiles(event)) return;
    // Without this the window navigates to the dropped file.
    event.preventDefault();
    const target = draggingOut ? undefined : readDropTarget(event.target);
    if (!target) {
      useDropToSaveStore.setState({ active: false, boardId: null });
      return;
    }
    event.dataTransfer.dropEffect = 'copy';
    useDropToSaveStore.setState({ active: true, boardId: target.boardId });
  },

  onDragLeave(event: DragEvent) {
    if (!hasFiles(event)) return;
    dragDepth -= 1;
    if (dragDepth <= 0) endDropToSave();
  },

  onDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const target = draggingOut ? undefined : readDropTarget(event.target);
    endDropToSave();
    const files = Array.from(event.dataTransfer.files);
    if (!target || files.length === 0) return;
    void window.sortieAPI.externalImport
      .saveDroppedFiles(files, target.boardId)
      .catch((error: unknown) => showIpcError(error, 'Could not add the dropped images'));
  },
};
