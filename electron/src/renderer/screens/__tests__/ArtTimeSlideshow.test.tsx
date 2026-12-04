import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from 'shared';
import { ArtTimeSlideshow } from '../ArtTimeSlideshow';

const images = [1, 2, 3].map((id) => ({ id, file_path: `/${id}.png` })) as SearchResult[];

function renderSlideshow() {
  const onEnd = vi.fn();
  const view = render(<ArtTimeSlideshow images={images} intervalSec={30} onEnd={onEnd} />);
  const progress = () => screen.getByTestId('art-time-progress');
  const image = () => view.container.querySelector('img')!;
  return { onEnd, progress, image, container: view.container };
}

afterEach(cleanup);

describe('ArtTimeSlideshow', () => {
  it('starts the timer only once the image has loaded', () => {
    const { progress, image } = renderSlideshow();
    expect(progress().style.animationPlayState).toBe('paused');
    expect(progress().style.animationDuration).toBe('30s');

    fireEvent.load(image());
    expect(progress().style.animationPlayState).toBe('running');
  });

  it('moves to the next image when the bar fills, and ends after the last one', () => {
    const { onEnd, progress } = renderSlideshow();
    expect(screen.getByText('1/3')).toBeTruthy();

    fireEvent.animationEnd(progress());
    expect(screen.getByText('2/3')).toBeTruthy();
    fireEvent.animationEnd(progress());
    fireEvent.animationEnd(progress());

    expect(onEnd).toHaveBeenCalledWith(images);
  });

  it('skips an image that fails to load and leaves it out of the end grid', () => {
    const { onEnd, image } = renderSlideshow();
    fireEvent.error(image());
    expect(screen.getByText('2/3')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEnd).toHaveBeenCalledWith(images.slice(1, 2));
  });

  it('ends on Escape with only the images shown so far', () => {
    const { onEnd, progress } = renderSlideshow();
    fireEvent.animationEnd(progress());
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onEnd).toHaveBeenCalledWith(images.slice(0, 2));
  });

  it('pauses and resumes the timer', () => {
    const { progress, image } = renderSlideshow();
    fireEvent.load(image());

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(progress().style.animationPlayState).toBe('paused');
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(progress().style.animationPlayState).toBe('running');
  });

  it('skips, and waits for the next image before the timer runs', () => {
    const { progress, image } = renderSlideshow();
    fireEvent.load(image());
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(progress().style.animationPlayState).toBe('paused');
  });

  it('stops with only the images shown so far', () => {
    const { onEnd } = renderSlideshow();
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    expect(onEnd).toHaveBeenCalledWith(images.slice(0, 1));
  });

  it('flips the image and keeps the flip on the next image', () => {
    const { image } = renderSlideshow();
    fireEvent.click(screen.getByTitle('Flip horizontally'));
    fireEvent.click(screen.getByTitle('Flip vertically'));
    expect(image().style.transform).toBe('scale(-1, -1)');

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(image().style.transform).toBe('scale(-1, -1)');
  });

  it('switches between black and white backgrounds', () => {
    const { container } = renderSlideshow();
    const root = container.firstElementChild!;
    expect(root.className).toContain('bg-black');

    fireEvent.click(screen.getByTitle('White background'));
    expect(root.className).toContain('bg-white');
  });

  it('keeps Cmd+K from reaching the app shortcut that would drop the session', () => {
    renderSlideshow();
    const appShortcut = vi.fn();
    window.addEventListener('keydown', appShortcut);

    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    window.removeEventListener('keydown', appShortcut);

    expect(appShortcut).not.toHaveBeenCalled();
  });
});
