import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  boardDropAttribute,
  dropToSaveHandlers,
  endDropToSave,
  IMAGE_SEARCH_DROP_ATTRIBUTE,
  markImageDragOut,
  useDropToSaveStore,
} from '../dropToSave';
import { installSortieAPIStub } from '../../test/sortieApiStub';

const saveDroppedFiles = vi.fn(() => Promise.resolve({ success: true }));
const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const dataTransfer = () => ({ types: ['Files'], files: [file], dropEffect: 'none' });

function Shell() {
  return (
    <div data-testid="shell" {...dropToSaveHandlers}>
      <div data-testid="gallery" />
      <div data-testid="search" {...IMAGE_SEARCH_DROP_ATTRIBUTE} />
      <div {...boardDropAttribute(4)}>
        <div data-testid="board" />
      </div>
    </div>
  );
}

function dragAndDrop(target: HTMLElement): void {
  fireEvent.dragEnter(target, { dataTransfer: dataTransfer() });
  fireEvent.dragOver(target, { dataTransfer: dataTransfer() });
  fireEvent.drop(target, { dataTransfer: dataTransfer() });
}

describe('drop to save', () => {
  beforeEach(() => {
    saveDroppedFiles.mockClear();
    installSortieAPIStub({ externalImport: { saveDroppedFiles } } as never);
    endDropToSave();
    render(<Shell />);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the drop target while dragging and saves to the gallery on drop', () => {
    fireEvent.dragOver(screen.getByTestId('gallery'), { dataTransfer: dataTransfer() });
    expect(useDropToSaveStore.getState()).toEqual({ active: true, boardId: null });

    fireEvent.drop(screen.getByTestId('gallery'), { dataTransfer: dataTransfer() });

    expect(useDropToSaveStore.getState().active).toBe(false);
    expect(saveDroppedFiles).toHaveBeenCalledWith([file], null);
  });

  it('adds files dropped on a board to that board', () => {
    dragAndDrop(screen.getByTestId('board'));

    expect(saveDroppedFiles).toHaveBeenCalledWith([file], 4);
  });

  it('leaves drops on a search bar to the search bar', () => {
    fireEvent.dragOver(screen.getByTestId('search'), { dataTransfer: dataTransfer() });
    expect(useDropToSaveStore.getState().active).toBe(false);

    fireEvent.drop(screen.getByTestId('search'), { dataTransfer: dataTransfer() });

    expect(saveDroppedFiles).not.toHaveBeenCalled();
  });

  it("ignores Sortie's own image being dragged out, then takes the next drop", () => {
    markImageDragOut();
    fireEvent.dragOver(screen.getByTestId('gallery'), { dataTransfer: dataTransfer() });
    expect(useDropToSaveStore.getState().active).toBe(false);
    fireEvent.drop(screen.getByTestId('gallery'), { dataTransfer: dataTransfer() });
    expect(saveDroppedFiles).not.toHaveBeenCalled();

    dragAndDrop(screen.getByTestId('gallery'));

    expect(saveDroppedFiles).toHaveBeenCalledWith([file], null);
  });

  it('forgets a drag out once the mouse is pressed again', () => {
    markImageDragOut();
    fireEvent.mouseDown(window);

    dragAndDrop(screen.getByTestId('gallery'));

    expect(saveDroppedFiles).toHaveBeenCalledWith([file], null);
  });
});
