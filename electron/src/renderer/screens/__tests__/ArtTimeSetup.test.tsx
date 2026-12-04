import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from 'shared';
import { installSortieAPIStub } from '../../test/sortieApiStub';
import { ArtTimeSetup } from '../ArtTimeSetup';
import type { ArtTimeSelection } from '../useArtTimeSelection';

const images = [1, 2].map((id) => ({ id, file_path: `/${id}.png` })) as SearchResult[];

function selection(overrides: Partial<ArtTimeSelection>): ArtTimeSelection {
  return {
    text: '',
    setText: vi.fn(),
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
  installSortieAPIStub({ getTagsWithCounts: vi.fn().mockResolvedValue([]) });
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
});
