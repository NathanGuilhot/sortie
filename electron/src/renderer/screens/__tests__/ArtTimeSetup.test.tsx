import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult, SortieAPI } from 'shared';
import { installSortieAPIStub } from '../../test/sortieApiStub';
import { useEmbedderStore } from '../../stores/embedderStore';
import { ArtTimeSetup } from '../ArtTimeSetup';
import type { ArtTimeSelection } from '../useArtTimeSelection';

const images = [1, 2].map((id) => ({ id, file_path: `/${id}.png` })) as SearchResult[];

function selection(overrides: Partial<ArtTimeSelection>): ArtTimeSelection {
  return {
    text: '',
    setText: vi.fn(),
    imageQuery: null,
    setImageQuery: vi.fn(),
    boards: [],
    setBoards: vi.fn(),
    colors: [],
    setColors: vi.fn(),
    favorites: false,
    setFavorites: vi.fn(),
    count: 10,
    setCount: vi.fn(),
    intervalSec: 60,
    setIntervalSec: vi.fn(),
    loading: false,
    failed: false,
    matchLabel: '2',
    available: 2,
    notEnough: true,
    deck: images,
    reshuffle: vi.fn(),
    ...overrides,
  };
}

const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Start/ });

beforeEach(() => {
  installSortieAPIStub({
    boards: { list: vi.fn().mockResolvedValue([]) } as unknown as SortieAPI['boards'],
  });
  useEmbedderStore.setState({ status: { state: 'idle' } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ArtTimeSetup', () => {
  it('shows a short selection in red and still lets the user start', () => {
    render(<ArtTimeSetup selection={selection({})} onStart={vi.fn()} />);

    expect(screen.getByText('2').className).toContain('text-red-600');
    expect(startButton().textContent).toBe('Start with 2');
    expect(startButton().disabled).toBe(false);
  });

  it('disables Start while the selection loads', () => {
    render(<ArtTimeSetup selection={selection({ loading: true })} onStart={vi.fn()} />);

    expect(startButton().disabled).toBe(true);
  });

  it('searches by an image pasted into the keyword field', async () => {
    // jsdom has no object URLs.
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:pasted';
      },
    );
    const setImageQuery = vi.fn();
    render(<ArtTimeSetup selection={selection({ setImageQuery })} onStart={vi.fn()} />);
    // jsdom's File has no arrayBuffer().
    const file = {
      size: 2,
      type: 'image/png',
      arrayBuffer: async () => new Uint8Array([7, 8]).buffer,
    };

    await act(async () => {
      fireEvent.paste(screen.getByPlaceholderText('Search photos...'), {
        clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }] },
      });
    });

    expect(setImageQuery).toHaveBeenCalledWith({
      bytes: new Uint8Array([7, 8]),
      previewUrl: 'blob:pasted',
    });
  });

  it('shows an attached image in place of the keywords and clears it', () => {
    const setImageQuery = vi.fn();
    const imageQuery = { bytes: new Uint8Array([1]), previewUrl: 'blob:query' };
    render(<ArtTimeSetup selection={selection({ imageQuery, setImageQuery })} onStart={vi.fn()} />);

    expect(screen.getByPlaceholderText<HTMLInputElement>('Similar to image').disabled).toBe(true);
    expect(screen.getByAltText('Query image').getAttribute('src')).toBe('blob:query');
    fireEvent.click(screen.getByTitle('Clear image search'));
    expect(setImageQuery).toHaveBeenCalledWith(null);
  });
});
