import type Database from 'better-sqlite3';
import { visibleImageSql } from './db-visibility';
import { type PaletteColor, parseOptionalJson } from 'shared';

export class DatabasePaletteRepository {
  constructor(private readonly db: Database.Database) {}

  insertPalette(imageId: number, palette: PaletteColor[]): void {
    this.db.transaction((colors: PaletteColor[]) => {
      this.db.prepare('DELETE FROM palette_colors WHERE image_id = ?').run(imageId);
      const insert = this.db.prepare(
        'INSERT INTO palette_colors (image_id, color_idx, weight, l, a, b) VALUES (?, ?, ?, ?, ?, ?)',
      );
      colors.forEach((color, index) => insert.run(imageId, index, color.weight, ...color.lab));
      this.db
        .prepare('UPDATE images SET palette_json = ? WHERE id = ?')
        .run(JSON.stringify(colors), imageId);
    })(palette);
  }

  getPalette(imageId: number): PaletteColor[] | null {
    const row = this.db.prepare('SELECT palette_json FROM images WHERE id = ?').get(imageId) as
      | { palette_json: string | null }
      | undefined;
    return parseOptionalJson<PaletteColor[]>(row?.palette_json);
  }

  getImagesMissingPalette(): Array<{ id: number; file_path: string }> {
    return this.db
      .prepare(
        `SELECT id, file_path FROM images
         WHERE palette_json IS NULL AND ${visibleImageSql()}`,
      )
      .all() as Array<{ id: number; file_path: string }>;
  }

  /**
   * Images with a palette color within `maxDistance` (OKLab) of every query
   * color, closest first. `imageIds` limits the search to those images;
   * without it, only visible images are searched.
   */
  findImagesNearColors(
    queryLabs: Array<[number, number, number]>,
    maxDistance: number,
    imageIds: number[] | null,
  ): Array<{ imageId: number; distance: number }> {
    if (queryLabs.length === 0 || imageIds?.length === 0) return [];

    const distances = queryLabs.map(
      (_, index) =>
        `MIN((pc.l - ?) * (pc.l - ?) + (pc.a - ?) * (pc.a - ?) + (pc.b - ?) * (pc.b - ?)) AS d${index}`,
    );
    const scope = imageIds
      ? 'pc.image_id IN (SELECT value FROM json_each(?))'
      : `pc.image_id IN (SELECT i.id FROM images i WHERE ${visibleImageSql('i')})`;
    const rows = this.db
      .prepare(
        `SELECT pc.image_id AS imageId, ${distances.join(', ')}
         FROM palette_colors pc
         WHERE ${scope}
         GROUP BY pc.image_id
         HAVING ${queryLabs.map((_, index) => `d${index} <= ?`).join(' AND ')}`,
      )
      .all(
        ...queryLabs.flatMap(([l, a, b]) => [l, l, a, a, b, b]),
        ...(imageIds ? [JSON.stringify(imageIds)] : []),
        ...queryLabs.map(() => maxDistance * maxDistance),
      ) as Array<Record<string, number>>;

    return rows
      .map((row) => ({
        imageId: row.imageId,
        distance: queryLabs.reduce((sum, _, index) => sum + Math.sqrt(row[`d${index}`]), 0),
      }))
      .sort((left, right) => left.distance - right.distance || left.imageId - right.imageId);
  }
}
