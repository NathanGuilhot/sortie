import { afterEach, describe, expect, it } from 'vitest';
import type { PaletteColor } from 'shared';
import { runDatabaseMigrations } from '../db-migrations';
import { hexToOklab } from '../palette';
import { createTestDb, seedImage, type TestDb } from '../testing/test-db';

let t: TestDb;

afterEach(() => t?.close());

function color(hex: string, weight: number): PaletteColor {
  return { hex, rgb: [0, 0, 0], lab: hexToOklab(hex)!, weight };
}

function near(hexes: string[], maxDistance: number, imageIds: number[] | null = null) {
  return t.manager.palettes
    .findImagesNearColors(
      hexes.map((hex) => hexToOklab(hex)!),
      maxDistance,
      imageIds,
    )
    .map((match) => match.imageId);
}

describe('findImagesNearColors', () => {
  it('keeps images with a palette color near the pick, closest first', () => {
    t = createTestDb();
    const exact = seedImage(t, '/exact.jpg');
    const close = seedImage(t, '/close.jpg');
    const far = seedImage(t, '/far.jpg');
    t.manager.palettes.insertPalette(exact, [color('#ffffff', 0.9), color('#3b82f6', 0.1)]);
    t.manager.palettes.insertPalette(close, [color('#4a8ff0', 1)]);
    t.manager.palettes.insertPalette(far, [color('#ef4444', 1)]);

    expect(near(['#3b82f6'], 0.12)).toEqual([exact, close]);
  });

  it('requires every picked color', () => {
    t = createTestDb();
    const both = seedImage(t, '/both.jpg');
    const redOnly = seedImage(t, '/red.jpg');
    t.manager.palettes.insertPalette(both, [color('#ef4444', 0.5), color('#3b82f6', 0.5)]);
    t.manager.palettes.insertPalette(redOnly, [color('#ef4444', 1)]);

    expect(near(['#ef4444', '#3b82f6'], 0.12)).toEqual([both]);
  });

  it('searches visible images, or exactly the listed ones', () => {
    t = createTestDb();
    const visible = seedImage(t, '/visible.jpg');
    const hidden = seedImage(t, '/hidden.jpg', { hidden: true });
    for (const id of [visible, hidden]) t.manager.palettes.insertPalette(id, [color('#3b82f6', 1)]);

    expect(near(['#3b82f6'], 0.12)).toEqual([visible]);
    expect(near(['#3b82f6'], 0.12, [hidden])).toEqual([hidden]);
    expect(near(['#3b82f6'], 0.12, [])).toEqual([]);
  });
});

describe('migration 26', () => {
  it('fills palette color coordinates from the stored palettes', () => {
    t = createTestDb();
    const id = seedImage(t, '/a.jpg');
    const palette = [color('#3b82f6', 0.75), color('#ffffff', 0.25)];
    t.raw.prepare('DELETE FROM palette_colors').run();
    t.raw
      .prepare('UPDATE images SET palette_json = ? WHERE id = ?')
      .run(JSON.stringify(palette), id);
    t.raw.pragma('user_version = 25');

    runDatabaseMigrations(t.raw, true);

    const rows = t.raw
      .prepare('SELECT image_id, color_idx, weight, l, a, b FROM palette_colors ORDER BY color_idx')
      .all();
    expect(rows).toEqual(
      palette.map((entry, index) => ({
        image_id: id,
        color_idx: index,
        weight: entry.weight,
        l: entry.lab[0],
        a: entry.lab[1],
        b: entry.lab[2],
      })),
    );
    expect(
      t.raw.prepare("SELECT name FROM sqlite_master WHERE name = 'vec_palette'").get(),
    ).toBeUndefined();
  });
});
