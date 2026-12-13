import { describe, expect, it } from 'vitest';
import { createTestDb, hexToOklab, seedFolder, seedImage, type TestDb } from 'pipeline';
import { CLIP_EMBEDDING_DIM } from 'shared';
import type { Image, Query, SearchResult } from 'shared';
import { DatabaseSearchService } from '../database/search';

function image(id: number): Image {
  return {
    id,
    file_path: `/photos/${id}.jpg`,
    file_name: `${id}.jpg`,
    file_size: 100,
    mime_type: 'image/jpeg',
    width: 100,
    height: 100,
    created_at: '2026-01-01T00:00:00.000Z',
    modified_at: '2026-01-01T00:00:00.000Z',
    captured_at: null,
    latitude: null,
    longitude: null,
    city: null,
    country: null,
    description: null,
    favorite: false,
    hidden: false,
    missing: false,
  };
}

// Unit vector rotated by theta in the first two dimensions: distance from
// clipVector(0) grows monotonically with theta, giving a deterministic ranking.
function clipVector(theta: number): number[] {
  const vector = new Array<number>(CLIP_EMBEDDING_DIM).fill(0);
  vector[0] = Math.cos(theta);
  vector[1] = Math.sin(theta);
  return vector;
}

describe('DatabaseSearchService.findSimilarImages', () => {
  it('excludes hidden and missing vector matches', async () => {
    const t = createTestDb();
    try {
      const queryId = seedImage(t, '/photos/1.jpg');
      const hiddenId = seedImage(t, '/photos/2.jpg', { hidden: true });
      const missingId = seedImage(t, '/photos/3.jpg', { missing: true });
      const visibleId = seedImage(t, '/photos/4.jpg');

      t.manager.vectors.insertEmbedding(queryId, clipVector(0));
      t.manager.vectors.insertEmbedding(hiddenId, clipVector(0.1));
      t.manager.vectors.insertEmbedding(missingId, clipVector(0.2));
      t.manager.vectors.insertEmbedding(visibleId, clipVector(0.3));

      const service = new DatabaseSearchService({
        requireDb: () => t.manager,
        getEmbedder: () => {
          throw new Error('embedder should not be used');
        },
        getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
        fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
      });

      const results = await service.findSimilarImages(queryId, 20);

      expect(results.map((result) => result.id)).toEqual([visibleId]);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService origin filtering', () => {
  function serviceFor(t: ReturnType<typeof createTestDb>, cacheKeys: string[]) {
    return new DatabaseSearchService({
      requireDb: () => t.manager,
      getEmbedder: () => {
        throw new Error('embedder should not be used');
      },
      getOrBuildShuffledIds: (cacheKey, loadIds) => {
        cacheKeys.push(cacheKey);
        return loadIds();
      },
      fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
    });
  }

  it('keys the filter cache per origin', async () => {
    const t = createTestDb();
    try {
      seedImage(t, '/photos/1.jpg', { originKind: 'downloaded', originDomain: 'tumblr.com' });
      const cacheKeys: string[] = [];
      const service = serviceFor(t, cacheKeys);

      await service.queryImages({ origin: { kind: 'downloaded' } });
      await service.queryImages({ origin: { domain: 'tumblr.com' } });

      expect(new Set(cacheKeys).size).toBe(2);
    } finally {
      t.close();
    }
  });

  it('reaches EXIF-less images through their acquisition date', async () => {
    const t = createTestDb();
    try {
      const saved = seedImage(t, '/photos/1.jpg', {
        originKind: 'downloaded',
        originDomain: 'tumblr.com',
        originAt: '2016-06-01T00:00:00.000Z',
      });
      seedImage(t, '/photos/2.jpg', {
        originKind: 'downloaded',
        originAt: '2024-06-01T00:00:00.000Z',
      });
      const shotThen = seedImage(t, '/photos/3.jpg', {
        originKind: 'camera',
        capturedAt: '2016-07-01T00:00:00.000Z',
      });

      const results = await serviceFor(t, []).queryImages({
        dateRange: { start: '2016-01-01T00:00:00.000Z', end: '2016-12-31T00:00:00.000Z' },
      });

      expect(results.images.map((result) => result.id).sort()).toEqual([saved, shotThen].sort());
    } finally {
      t.close();
    }
  });

  it('counts kinds and domains for the filter control', () => {
    const t = createTestDb();
    try {
      seedImage(t, '/photos/1.jpg', { originKind: 'downloaded', originDomain: 'tumblr.com' });
      seedImage(t, '/photos/2.jpg', { originKind: 'downloaded', originDomain: 'tumblr.com' });
      seedImage(t, '/photos/3.jpg', { originKind: 'screenshot' });
      seedImage(t, '/photos/4.jpg', {
        originKind: 'downloaded',
        originDomain: 'x.com',
        hidden: true,
      });

      const facets = t.manager.images.getOriginFacets();

      expect(facets.kinds).toEqual([
        { kind: 'downloaded', count: 2 },
        { kind: 'screenshot', count: 1 },
      ]);
      expect(facets.domains).toEqual([{ domain: 'tumblr.com', count: 2 }]);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService gallery totals', () => {
  it('reports the full filtered size when only the first page is loaded', async () => {
    const t = createTestDb();
    try {
      for (let index = 0; index < 101; index++) {
        seedImage(t, `/photos/saved-${index}.jpg`, {
          originKind: 'downloaded',
          originDomain: 'tumblr.com',
        });
      }
      seedImage(t, '/photos/screenshot.jpg', { originKind: 'screenshot' });

      const page = await new DatabaseSearchService({
        requireDb: () => t.manager,
        getEmbedder: () => {
          throw new Error('embedder should not be used');
        },
        getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
        fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
      }).queryImages({ origin: { kind: 'downloaded' }, limit: 100 });

      expect(page).toMatchObject({ total: 101 });
      expect(page.images).toHaveLength(100);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService OCR text search', () => {
  const ocrBlock = (text: string) => ({
    text,
    bbox: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 },
    confidence: 0.9,
  });

  function textService(
    t: ReturnType<typeof createTestDb>,
    embedText: (text: string) => Promise<number[]> = async () => clipVector(0),
  ) {
    const embedded: string[] = [];
    const service = new DatabaseSearchService({
      requireDb: () => t.manager,
      getEmbedder: () =>
        ({
          embedText: (text: string) => {
            embedded.push(text);
            return embedText(text);
          },
        }) as unknown as ReturnType<
          ConstructorParameters<typeof DatabaseSearchService>[0]['getEmbedder']
        >,
      getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
      fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
    });
    return { service, embedded };
  }

  it('puts text matches first, then visual results, without duplicates', async () => {
    const t = createTestDb();
    try {
      const visualBest = seedImage(t, '/photos/1.jpg');
      const textFar = seedImage(t, '/photos/2.jpg');
      const textNear = seedImage(t, '/photos/3.jpg');
      t.manager.vectors.insertEmbedding(visualBest, clipVector(0));
      t.manager.vectors.insertEmbedding(textNear, clipVector(0.2));
      t.manager.vectors.insertEmbedding(textFar, clipVector(0.4));
      t.manager.ocr.saveImageOcr(textFar, [ocrBlock('Big SALE today')]);
      t.manager.ocr.saveImageOcr(textNear, [ocrBlock('sale')]);

      const { images } = await textService(t).service.queryImages({ text: 'sale' });

      expect(images.map((result) => result.id)).toEqual([textNear, textFar, visualBest]);
      expect(images[0].ocrMatch?.ranges).toEqual([{ block: 0, start: 0, end: 4 }]);
      expect(images[1].ocrMatch?.blocks[0]).toMatchObject({ text: 'Big SALE today', index: 0 });
      expect(images[2].ocrMatch).toBeUndefined();
    } finally {
      t.close();
    }
  });

  it('with quotes, shows only text matches and skips CLIP when nothing else is typed', async () => {
    const t = createTestDb();
    try {
      const visual = seedImage(t, '/photos/1.jpg');
      const text = seedImage(t, '/photos/2.jpg');
      t.manager.vectors.insertEmbedding(visual, clipVector(0));
      t.manager.ocr.saveImageOcr(text, [ocrBlock('Open late')]);

      const { service, embedded } = textService(t);
      const { images } = await service.queryImages({ text: '"open late"' });

      expect(images.map((result) => result.id)).toEqual([text]);
      expect(embedded).toEqual([]);
    } finally {
      t.close();
    }
  });

  it('ranks quoted matches by the unquoted words', async () => {
    const t = createTestDb();
    try {
      const far = seedImage(t, '/photos/1.jpg');
      const near = seedImage(t, '/photos/2.jpg');
      t.manager.vectors.insertEmbedding(far, clipVector(0.5));
      t.manager.vectors.insertEmbedding(near, clipVector(0.1));
      t.manager.ocr.saveImageOcr(far, [ocrBlock('sale')]);
      t.manager.ocr.saveImageOcr(near, [ocrBlock('sale')]);

      const { service, embedded } = textService(t);
      const { images } = await service.queryImages({ text: 'poster "sale"' });

      expect(embedded).toEqual(['poster']);
      expect(images.map((result) => result.id)).toEqual([near, far]);
    } finally {
      t.close();
    }
  });

  it('still returns text matches when CLIP fails', async () => {
    const t = createTestDb();
    try {
      const id = seedImage(t, '/photos/1.jpg');
      t.manager.ocr.saveImageOcr(id, [ocrBlock('sale')]);

      const { images } = await textService(t, async () => {
        throw new Error('model missing');
      }).service.queryImages({ text: 'sale' });

      expect(images.map((result) => result.id)).toEqual([id]);
    } finally {
      t.close();
    }
  });

  it('applies the other filters to text matches', async () => {
    const t = createTestDb();
    try {
      const plain = seedImage(t, '/photos/1.jpg');
      const fav = seedImage(t, '/photos/2.jpg');
      t.raw.prepare('UPDATE images SET favorite = 1 WHERE id = ?').run(fav);
      t.manager.ocr.saveImageOcr(plain, [ocrBlock('sale')]);
      t.manager.ocr.saveImageOcr(fav, [ocrBlock('sale')]);

      const { images } = await textService(t).service.queryImages({
        text: '"sale"',
        favorites: true,
      });

      expect(images.map((result) => result.id)).toEqual([fav]);
    } finally {
      t.close();
    }
  });

  it('leaves half the page to visual results when text matches abound', async () => {
    const t = createTestDb();
    try {
      const textIds: number[] = [];
      for (let index = 0; index < 6; index++) {
        const id = seedImage(t, `/photos/text-${index}.jpg`);
        t.manager.ocr.saveImageOcr(id, [ocrBlock('sale')]);
        textIds.push(id);
      }
      const visualIds: number[] = [];
      for (let index = 0; index < 6; index++) {
        const id = seedImage(t, `/photos/visual-${index}.jpg`);
        t.manager.vectors.insertEmbedding(id, clipVector(index * 0.01));
        visualIds.push(id);
      }

      const { images } = await textService(t).service.queryImages({ text: 'sale', limit: 4 });

      expect(images.filter((result) => result.ocrMatch)).toHaveLength(2);
      expect(images.slice(2).map((result) => result.id)).toEqual(visualIds.slice(0, 2));
    } finally {
      t.close();
    }
  });
});

const RED = '#ff0000';
const BLUE = '#0000ff';

function searchIds(t: TestDb) {
  const service = new DatabaseSearchService({
    requireDb: () => t.manager,
    getEmbedder: () =>
      ({
        embedText: async () => clipVector(0),
        embedImage: async () => clipVector(0),
      }) as unknown as ReturnType<
        ConstructorParameters<typeof DatabaseSearchService>[0]['getEmbedder']
      >,
    getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
    fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
  });
  return async (query: Query) =>
    (await service.queryImages(query)).images.map((result) => result.id);
}

function paint(t: TestDb, id: number, hex: string) {
  t.manager.palettes.insertPalette(id, [{ hex, rgb: [0, 0, 0], lab: hexToOklab(hex)!, weight: 1 }]);
}

function writeSale(t: TestDb, id: number) {
  t.manager.ocr.saveImageOcr(id, [
    { text: 'sale', bbox: { x: 0, y: 0, width: 1, height: 1 }, confidence: 1 },
  ]);
}

describe('DatabaseSearchService filters in every search mode', () => {
  const inRange = { start: '2020-01-01T00:00:00.000Z', end: '2020-12-31T00:00:00.000Z' };

  const modes: Record<string, Query> = {
    'no search': {},
    keyword: { text: 'sale' },
    'quoted text': { text: '"sale"' },
    'similar image': { imageBytes: new Uint8Array([1]) },
    color: { palette: [RED] },
  };

  const filtersFor = (folderId: number): Record<string, Query> => ({
    favorites: { favorites: true },
    folder: { folderId },
    board: { boards: ['cats'] },
    'origin kind': { origin: { kind: 'downloaded' } },
    'origin domain': { origin: { domain: 'tumblr.com' } },
    'date range': { dateRange: inRange },
    color: { palette: [RED] },
  });

  interface Traits {
    favorite: boolean;
    inFolder: boolean;
    board: boolean;
    kind: 'downloaded' | 'screenshot';
    domain: string;
    capturedAt: string;
    color: string;
    hidden: boolean;
    searchable: boolean;
  }

  const matching: Traits = {
    favorite: true,
    inFolder: true,
    board: true,
    kind: 'downloaded',
    domain: 'tumblr.com',
    capturedAt: '2020-06-01T00:00:00.000Z',
    color: RED,
    hidden: false,
    searchable: true,
  };

  function seedLibrary() {
    const t = createTestDb();
    const folderId = seedFolder(t, '/lib');
    let count = 0;
    const add = (traits: Partial<Traits>) => {
      const trait = { ...matching, ...traits };
      const id = seedImage(t, `${trait.inFolder ? '/lib' : '/other'}/${count++}.jpg`, {
        hidden: trait.hidden,
        originKind: trait.kind,
        originDomain: trait.domain,
        capturedAt: trait.capturedAt,
      });
      if (trait.favorite) t.raw.prepare('UPDATE images SET favorite = 1 WHERE id = ?').run(id);
      if (trait.board) {
        const board = t.manager.boards.createBoard('cats');
        t.manager.boards.addImagesToBoard([id], board.id);
      }
      paint(t, id, trait.color);
      if (trait.searchable) {
        t.manager.vectors.insertEmbedding(id, clipVector(0.01));
        writeSale(t, id);
      }
      return id;
    };

    const target = add({});
    const misses: Record<string, number> = {
      favorites: add({ favorite: false }),
      folder: add({ inFolder: false }),
      board: add({ board: false }),
      'origin kind': add({ kind: 'screenshot' }),
      'origin domain': add({ domain: 'x.com' }),
      'date range': add({ capturedAt: '2010-06-01T00:00:00.000Z' }),
      color: add({ color: BLUE }),
    };
    const hidden = add({ hidden: true });

    return { t, folderId, target, misses, hidden, search: searchIds(t) };
  }

  const cases = Object.keys(modes).flatMap((mode) =>
    Object.keys(filtersFor(0)).map((filter) => [mode, filter] as const),
  );

  it.each(cases)('%s with the %s filter', async (mode, filter) => {
    const { t, folderId, target, misses, search } = seedLibrary();
    try {
      const ids = await search({ ...modes[mode], ...filtersFor(folderId)[filter] });

      expect(ids).toContain(target);
      expect(ids).not.toContain(misses[filter]);
    } finally {
      t.close();
    }
  });

  it.each(Object.keys(modes))('%s combines every filter', async (mode) => {
    const { t, folderId, target, search } = seedLibrary();
    try {
      const ids = await search({
        ...modes[mode],
        favorites: true,
        folderId,
        boards: ['cats'],
        origin: { kind: 'downloaded', domain: 'tumblr.com' },
        dateRange: inRange,
        palette: [RED],
      });

      expect(ids).toEqual([target]);
    } finally {
      t.close();
    }
  });

  it.each(Object.keys(modes))('%s shows hidden images only on request', async (mode) => {
    const { t, hidden, search } = seedLibrary();
    try {
      expect(await search(modes[mode])).not.toContain(hidden);
      expect(await search({ ...modes[mode], includeHidden: true })).toContain(hidden);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService search inside a small folder', () => {
  function seedFolderBehind(count: number, seedOther: (t: TestDb, id: number) => void) {
    const t = createTestDb();
    const folderId = seedFolder(t, '/lib');
    const inFolder = seedImage(t, '/lib/1.jpg');
    paint(t, inFolder, '#e00000');
    writeSale(t, inFolder);
    t.manager.vectors.insertEmbedding(inFolder, clipVector(0.5));
    for (let index = 0; index < count; index++) {
      seedOther(t, seedImage(t, `/other/${index}.jpg`));
    }
    return { t, folderId, inFolder, search: searchIds(t) };
  }

  it('finds a similar image behind many closer ones elsewhere', async () => {
    const { t, folderId, inFolder, search } = seedFolderBehind(300, (t, id) =>
      t.manager.vectors.insertEmbedding(id, clipVector(0.01)),
    );
    try {
      expect(await search({ imageBytes: new Uint8Array([1]), folderId })).toEqual([inFolder]);
    } finally {
      t.close();
    }
  });

  it('finds a color match behind many closer ones elsewhere', async () => {
    const { t, folderId, inFolder, search } = seedFolderBehind(500, (t, id) => paint(t, id, RED));
    try {
      expect(await search({ palette: [RED], folderId })).toEqual([inFolder]);
      expect(await search({ text: 'sale', palette: [RED], folderId })).toEqual([inFolder]);
    } finally {
      t.close();
    }
  });

  it('finds a text match behind many newer ones elsewhere', async () => {
    const { t, folderId, inFolder, search } = seedFolderBehind(2100, writeSale);
    try {
      expect(await search({ text: '"sale"', folderId })).toEqual([inFolder]);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService color filter', () => {
  let count = 0;
  function seed(t: TestDb, color: string, theta: number) {
    const id = seedImage(t, `/photos/${count++}.jpg`);
    paint(t, id, color);
    t.manager.vectors.insertEmbedding(id, clipVector(theta));
    return id;
  }

  it('keeps the search order and drops images without the color', async () => {
    const t = createTestDb();
    try {
      const closeMatch = seed(t, '#e01010', 0.1);
      const exactColor = seed(t, RED, 0.3);
      seed(t, BLUE, 0.01);
      const search = searchIds(t);

      for (const query of [{ text: 'beach' }, { imageBytes: new Uint8Array([1]) }]) {
        expect(await search({ ...query, palette: [RED] })).toEqual([closeMatch, exactColor]);
      }
    } finally {
      t.close();
    }
  });

  it('orders a color search by closeness and counts every match', async () => {
    const t = createTestDb();
    try {
      seed(t, '#e01010', 0.1);
      const exact = seed(t, RED, 0.2);
      seed(t, BLUE, 0.3);
      const service = new DatabaseSearchService({
        requireDb: () => t.manager,
        getEmbedder: () => {
          throw new Error('embedder should not be used');
        },
        getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
        fetchImagesByIdsInOrder: (ids) => ids.map((id) => image(id)) as SearchResult[],
      });

      const page = await service.queryImages({ palette: [RED], limit: 1 });

      expect(page.images.map((result) => result.id)).toEqual([exact]);
      expect(page.total).toBe(2);
    } finally {
      t.close();
    }
  });

  it('ranks a color shared by more images than one vector query returns', async () => {
    const t = createTestDb();
    try {
      // More blue images than one nearest-neighbor query returns, all closer
      // than any red one, so the red ones must be ranked one by one.
      for (let index = 0; index < 4100; index++) seed(t, BLUE, 0.001);
      const reds = [0.2, 0.3, 0.4].map((theta) => seed(t, RED, theta));
      for (let index = 0; index < 4100; index++) seed(t, RED, 0.5 + index / 100000);
      const search = searchIds(t);

      expect(await search({ text: 'beach', palette: [RED], limit: 3 })).toEqual(reds);
      expect(await search({ text: 'beach', palette: [BLUE], limit: 3 })).toHaveLength(3);
    } finally {
      t.close();
    }
  });
});

describe('DatabaseSearchService recently added sort', () => {
  function seedAddedAt(t: TestDb, filePath: string, createdAt: string, hidden = false) {
    const id = seedImage(t, filePath, { hidden });
    t.raw.prepare('UPDATE images SET created_at = ? WHERE id = ?').run(createdAt, id);
    return id;
  }

  it('lists newest additions first, ties by newest id, without hidden images', async () => {
    const t = createTestDb();
    try {
      const oldest = seedAddedAt(t, '/lib/a.jpg', '2026-08-09 12:00:00');
      const newest = seedAddedAt(t, '/lib/b.jpg', '2026-12-05 07:04:34');
      const middle = seedAddedAt(t, '/lib/c.jpg', '2026-12-02 10:00:00');
      const sameSecond = seedAddedAt(t, '/lib/d.jpg', '2026-12-05 07:04:34');
      seedAddedAt(t, '/lib/e.jpg', '2026-12-06 00:00:00', true);

      expect(await searchIds(t)({ recentlyAdded: true })).toEqual([
        sameSecond,
        newest,
        middle,
        oldest,
      ]);
    } finally {
      t.close();
    }
  });

  it('pages newest first and reports the whole set as the total', async () => {
    const t = createTestDb();
    try {
      const ids = ['01', '05', '03', '04', '02'].map((day) =>
        seedAddedAt(t, `/lib/${day}.jpg`, `2026-12-${day} 00:00:00`),
      );
      const [day1, day5, day3, day4, day2] = ids;
      const service = new DatabaseSearchService({
        requireDb: () => t.manager,
        getEmbedder: () => {
          throw new Error('embedder should not be used');
        },
        getOrBuildShuffledIds: (_cacheKey, loadIds) => loadIds(),
        fetchImagesByIdsInOrder: (pageIds) => pageIds.map((id) => image(id)) as SearchResult[],
      });

      const first = await service.queryImages({ recentlyAdded: true, limit: 2, offset: 0 });
      const second = await service.queryImages({ recentlyAdded: true, limit: 2, offset: 2 });
      const last = await service.queryImages({ recentlyAdded: true, limit: 2, offset: 4 });

      expect(first.images.map((result) => result.id)).toEqual([day5, day4]);
      expect(second.images.map((result) => result.id)).toEqual([day3, day2]);
      expect(last.images.map((result) => result.id)).toEqual([day1]);
      expect([first.total, second.total, last.total]).toEqual([5, 5, 5]);
    } finally {
      t.close();
    }
  });

  it('keeps the other filters and orders color matches by recency', async () => {
    const t = createTestDb();
    try {
      const folderId = seedFolder(t, '/lib');
      const oldRed = seedAddedAt(t, '/lib/old-red.jpg', '2026-01-01 00:00:00');
      const newRed = seedAddedAt(t, '/lib/new-red.jpg', '2026-06-01 00:00:00');
      const newBlue = seedAddedAt(t, '/lib/new-blue.jpg', '2026-07-01 00:00:00');
      const outside = seedAddedAt(t, '/other/red.jpg', '2026-12-01 00:00:00');
      paint(t, oldRed, RED);
      paint(t, newRed, '#f00000');
      paint(t, newBlue, BLUE);
      paint(t, outside, RED);
      const search = searchIds(t);

      expect(await search({ recentlyAdded: true, folderId })).toEqual([newBlue, newRed, oldRed]);
      // Closest color first without the sort: the exact red leads.
      expect(await search({ palette: [RED], folderId })).toEqual([oldRed, newRed]);
      expect(await search({ recentlyAdded: true, palette: [RED], folderId })).toEqual([
        newRed,
        oldRed,
      ]);
    } finally {
      t.close();
    }
  });
});
