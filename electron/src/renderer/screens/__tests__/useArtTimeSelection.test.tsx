import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Query, SearchResult } from 'shared';
import { installSortieAPIStub } from '../../test/sortieApiStub';
import { MAX_SESSION_IMAGES, useArtTimeSelection } from '../useArtTimeSelection';

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
const makeImages = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    file_path: `/${i + 1}.png`,
  })) as SearchResult[];

/** Answers like the main process: filter-only queries page through `total` matches. */
function libraryOf(total: number) {
  return vi.fn(async (q: Query) => ({
    images: makeImages(Math.min(q.limit ?? 100, total)),
    total,
  }));
}

describe('useArtTimeSelection', () => {
  let query: ReturnType<typeof libraryOf>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setup(library: ReturnType<typeof libraryOf>) {
    query = library;
    installSortieAPIStub({ query });
    return renderHook(() => useArtTimeSelection(), { wrapper: strict });
  }

  async function settle() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
  }

  it('samples filter-only matches from a random page, not always the first one', async () => {
    const { result } = setup(libraryOf(796));
    await settle();

    const pageCall = query.mock.calls.at(-1)![0];
    expect(pageCall.limit).toBe(MAX_SESSION_IMAGES);
    expect(pageCall.offset).toBe(Math.floor(0.5 * (796 - MAX_SESSION_IMAGES + 1)));
    expect(result.current.loading).toBe(false);
    expect(result.current.matchLabel).toBe('796');
    expect(result.current.deck).toHaveLength(10);
    expect(result.current.notEnough).toBe(false);
  });

  it('flags a shortfall and deals every match when fewer images match than the count', async () => {
    const { result } = setup(libraryOf(2));
    await settle();

    expect(result.current.notEnough).toBe(true);
    expect(result.current.deck).toHaveLength(2);
  });

  it('shows a capped count when a keyword search fills the whole page', async () => {
    const { result } = setup(libraryOf(MAX_SESSION_IMAGES));
    await settle();

    act(() => result.current.setText('hands'));
    await settle();

    const lastCall = query.mock.calls.at(-1)![0];
    expect(lastCall).toMatchObject({ text: 'hands', limit: MAX_SESSION_IMAGES, offset: 0 });
    expect(result.current.matchLabel).toBe(`${MAX_SESSION_IMAGES}+`);
  });

  it('searches by an attached image and revokes its preview once cleared', async () => {
    // jsdom has no object URLs.
    const revoke = vi.fn();
    vi.stubGlobal(
      'URL',
      class extends URL {
        static revokeObjectURL = revoke;
      },
    );
    const { result } = setup(libraryOf(MAX_SESSION_IMAGES));
    await settle();
    const bytes = new Uint8Array([1, 2, 3]);

    act(() => result.current.setImageQuery({ bytes, previewUrl: 'blob:query' }));
    await settle();

    expect(query.mock.calls.at(-1)![0]).toMatchObject({ imageBytes: bytes, offset: 0 });

    act(() => result.current.setImageQuery(null));
    expect(revoke).toHaveBeenCalledWith('blob:query');
  });

  it('deals a keyword session from the top 50 matches, then from the rest', async () => {
    const { result } = setup(libraryOf(MAX_SESSION_IMAGES));
    act(() => result.current.setText('hands'));
    await settle();

    act(() => result.current.setCount(60));
    const ids = result.current.deck.map((image) => image.id);
    expect(ids.slice(0, 50).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
    expect(ids.slice(50).every((id) => id > 50)).toBe(true);
  });

  it('reports loading from a filter change until the new results arrive', async () => {
    const { result } = setup(libraryOf(20));
    await settle();

    act(() => result.current.setFavorites(true));
    expect(result.current.loading).toBe(true);
    await settle();
    expect(result.current.loading).toBe(false);
  });

  it('fetches a new sample on reshuffle', async () => {
    const { result } = setup(libraryOf(20));
    await settle();
    const calls = query.mock.calls.length;

    act(() => result.current.reshuffle());
    expect(result.current.loading).toBe(true);
    await settle();

    expect(query.mock.calls.length).toBeGreaterThan(calls);
    expect(result.current.loading).toBe(false);
  });

  it('marks a failed query as failed, not as zero matches', async () => {
    const { result } = setup(vi.fn().mockRejectedValue(new Error('db closed')));
    await settle();

    expect(result.current.failed).toBe(true);
    expect(result.current.available).toBe(0);
  });

  it('keeps the count a whole number between 1 and the session maximum', () => {
    const { result } = setup(libraryOf(0));

    act(() => result.current.setCount(0));
    expect(result.current.count).toBe(1);
    act(() => result.current.setCount(2.6));
    expect(result.current.count).toBe(3);
    act(() => result.current.setCount(5000));
    expect(result.current.count).toBe(MAX_SESSION_IMAGES);
  });
});
