import { describe, expect, it } from 'vitest';
import { clampView, fitScale, toggleTargetScale, zoomAt } from '../useViewerZoom';

const stage = { width: 1032, height: 832 }; // 1000 x 800 once the fit padding is removed

describe('viewer zoom', () => {
  it('fits a large image without enlarging a small one', () => {
    expect(fitScale({ width: 4000, height: 3000 }, stage)).toBeCloseTo(0.25);
    expect(fitScale({ width: 64, height: 64 }, stage)).toBe(1);
  });

  it('double-click enlarges a sprite to fill the stage and a photo to actual pixels', () => {
    expect(toggleTargetScale({ width: 64, height: 80 }, stage)).toBeCloseTo(10);
    expect(toggleTargetScale({ width: 4000, height: 3000 }, stage)).toBe(1);
    expect(toggleTargetScale({ width: 1200, height: 900 }, stage)).toBeCloseTo(1.66, 1);
  });

  it('keeps the image point under the cursor in place', () => {
    const natural = { width: 4000, height: 3000 };
    const fitted = { scale: 0.25, x: 0, y: 0 };
    const anchor = { x: 200, y: -100 };
    const next = zoomAt(fitted, 1, anchor, natural, stage);
    // Image coordinate under the anchor, before and after.
    const before = {
      x: (anchor.x - fitted.x) / fitted.scale,
      y: (anchor.y - fitted.y) / fitted.scale,
    };
    const after = { x: (anchor.x - next.x) / next.scale, y: (anchor.y - next.y) / next.scale };
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('never zooms out past fit and never pans an edge into view', () => {
    const natural = { width: 4000, height: 3000 };
    expect(
      zoomAt({ scale: 1, x: 0, y: 0 }, 0.01, { x: 0, y: 0 }, natural, stage).scale,
    ).toBeCloseTo(0.25);
    const panned = clampView({ scale: 1, x: 99999, y: -99999 }, natural, stage);
    expect(panned.x).toBe((4000 - stage.width) / 2);
    expect(panned.y).toBe(-(3000 - stage.height) / 2);
    expect(clampView({ scale: 1, x: 50, y: 50 }, { width: 64, height: 64 }, stage)).toEqual({
      scale: 1,
      x: 0,
      y: 0,
    });
  });
});
