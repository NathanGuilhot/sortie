import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { RefreshControl } from '../RefreshControl';
import { useImageStore } from '../../stores/imageStore';

describe('RefreshControl', () => {
  afterEach(() => {
    useImageStore.setState({ lastQuery: null });
  });

  it('offers a reshuffle only while the gallery is shuffled', () => {
    const ref = createRef<HTMLDivElement>();

    useImageStore.setState({ lastQuery: {} });
    const shuffled = render(<RefreshControl scrollContainerRef={ref} />);
    expect(shuffled.queryByTitle('Reshuffle gallery')).toBeTruthy();
    shuffled.unmount();

    useImageStore.setState({ lastQuery: { recentlyAdded: true } });
    const recent = render(<RefreshControl scrollContainerRef={ref} />);
    expect(recent.queryByTitle('Reshuffle gallery')).toBeNull();
  });
});
