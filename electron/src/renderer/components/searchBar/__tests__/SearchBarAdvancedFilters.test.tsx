import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchBarAdvancedFilters } from '../SearchBarAdvancedFilters';
import { useImageStore } from '../../../stores/imageStore';
import { useUIStore } from '../../../stores/uiStore';

vi.mock('../useSearchFilterData', () => ({
  useSearchFilterData: () => ({ folders: [], origins: { kinds: [], domains: [] } }),
}));

const recentlyAddedBox = () => screen.getByLabelText<HTMLInputElement>('Recently added first');

describe('SearchBarAdvancedFilters sort', () => {
  afterEach(() => {
    cleanup();
    useUIStore.getState().clearFilters();
    useImageStore.setState({ activeImageQuery: null });
  });

  it.each([
    ['no search', () => {}, false],
    ['a text search', () => useUIStore.getState().setSearchQuery('sunset'), true],
    ['only quotes, which is not a search', () => useUIStore.getState().setSearchQuery('""'), false],
    [
      'an image search',
      () =>
        useImageStore.setState({
          activeImageQuery: { bytes: new Uint8Array([1]), previewUrl: 'blob:x' },
        }),
      true,
    ],
  ])('with %s, greys out the sort: %s', (_label, setup, greyed) => {
    setup();
    render(<SearchBarAdvancedFilters showDivider={false} />);
    expect(recentlyAddedBox().closest('.opacity-50') !== null).toBe(greyed);
  });

  it('still lets the greyed-out sort change', async () => {
    useUIStore.getState().setSearchQuery('sunset');
    render(<SearchBarAdvancedFilters showDivider={false} />);
    expect(recentlyAddedBox().disabled).toBe(false);
    await userEvent.setup().click(recentlyAddedBox());
    expect(useUIStore.getState().recentlyAdded).toBe(true);
  });
});
