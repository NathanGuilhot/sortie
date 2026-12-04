import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from 'shared';
import { installSortieAPIStub } from '../../test/sortieApiStub';
import { useUIStore } from '../../stores/uiStore';
import { ArtTimeScreen } from '../ArtTimeScreen';
import { startNewArtTimeSession } from '../artTimeCommands';

const images = [1, 2, 3].map((id) => ({ id, file_path: `/${id}.png` })) as SearchResult[];
const reshuffle = vi.fn();

vi.mock('../useArtTimeSelection', () => ({
  useArtTimeSelection: () => ({ deck: images, intervalSec: 30, reshuffle }),
}));
vi.mock('../ArtTimeSetup', () => ({
  ArtTimeSetup: ({ onStart }: { onStart: () => void }) => <button onClick={onStart}>Start</button>,
}));
vi.mock('../../components/MasonryGrid', () => ({ MasonryGrid: () => null }));
vi.mock('../../components/ImageViewerModal', () => ({ ImageViewerModal: () => null }));

function finishSessionAfterTwoImages() {
  render(<ArtTimeScreen />);
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  fireEvent.keyDown(window, { key: 'Escape' });
}

beforeEach(() => {
  installSortieAPIStub({});
  reshuffle.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ArtTimeScreen', () => {
  it('shows the session images count in the footer until the end screen closes', () => {
    finishSessionAfterTwoImages();

    expect(screen.getByText('Congrats! Session completed')).toBeTruthy();
    expect(useUIStore.getState().footerStatus).toBe('2 images');

    cleanup();
    expect(useUIStore.getState().footerStatus).toBeNull();
  });

  it('goes back to a new setup from the sidebar, only from the end screen', () => {
    render(<ArtTimeScreen />);
    act(() => startNewArtTimeSession.invoke());
    expect(reshuffle).not.toHaveBeenCalled();
    cleanup();

    finishSessionAfterTwoImages();
    expect(screen.getByText('Congrats! Session completed')).toBeTruthy();
    expect(reshuffle).not.toHaveBeenCalled();
    act(() => startNewArtTimeSession.invoke());

    expect(reshuffle).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  });
});
