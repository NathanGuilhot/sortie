import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb, seedImage, type TestDb } from '../testing/test-db';

describe('DatabaseTagRepository.setUserTags', () => {
  let testDb: TestDb | null = null;

  afterEach(() => {
    testDb?.close();
    testDb = null;
  });

  it('replaces user tags, preserves existing tag positions, and removes stale user links', () => {
    testDb = createTestDb();
    const imageId = seedImage(testDb, '/photos/a.jpg');
    const raw = testDb.raw;

    raw.prepare("INSERT INTO tags (name, category) VALUES ('machine', 'auto')").run();
    const machineTagId = (
      raw.prepare("SELECT id FROM tags WHERE name = 'machine'").get() as { id: number }
    ).id;
    raw
      .prepare(
        "INSERT INTO image_tags (image_id, tag_id, source, position) VALUES (?, ?, 'auto', 7)",
      )
      .run(imageId, machineTagId);

    testDb.manager.tags.setUserTags(imageId, ['one', 'two']);
    testDb.manager.tags.setUserTags(imageId, ['two', 'three']);

    expect(
      raw
        .prepare(
          `SELECT t.name, it.source, it.position
           FROM image_tags it JOIN tags t ON t.id = it.tag_id
           WHERE it.image_id = ? ORDER BY t.name`,
        )
        .all(imageId),
    ).toEqual([
      { name: 'machine', source: 'auto', position: 7 },
      { name: 'three', source: 'user', position: 0 },
      { name: 'two', source: 'user', position: 0 },
    ]);
  });
});

describe('DatabaseImageRepository.getImageIdByPath', () => {
  let testDb: TestDb | null = null;

  afterEach(() => {
    testDb?.close();
    testDb = null;
  });

  it('finds a Windows path through forward-slash spelling', () => {
    testDb = createTestDb();
    const imageId = seedImage(testDb, 'C:\\Photos\\a.jpg');

    expect(testDb.manager.images.getImageIdByPath('C:/Photos/a.jpg')).toBe(imageId);
  });
});

describe('DatabaseImageRepository.findVisibleImageId', () => {
  let testDb: TestDb | null = null;

  afterEach(() => {
    testDb?.close();
    testDb = null;
  });

  function setHash(t: TestDb, imageId: number, hash: string): void {
    t.raw.prepare('UPDATE images SET file_hash = ? WHERE id = ?').run(hash, imageId);
  }

  it('prefers the image at the path, then one with the same bytes', () => {
    testDb = createTestDb();
    const samePath = seedImage(testDb, '/photos/a.jpg');
    const sameBytes = seedImage(testDb, '/photos/b.jpg');
    setHash(testDb, samePath, 'path-hash');
    setHash(testDb, sameBytes, 'shared');

    expect(testDb.manager.images.findVisibleImageId('/photos/a.jpg', 'shared')).toBe(samePath);
    expect(testDb.manager.images.findVisibleImageId('/Desktop/b.jpg', 'shared')).toBe(sameBytes);
    expect(testDb.manager.images.findVisibleImageId('/Desktop/c.jpg', 'other')).toBeNull();
  });

  it('skips hidden and missing images', () => {
    testDb = createTestDb();
    setHash(testDb, seedImage(testDb, '/photos/hidden.jpg', { hidden: true }), 'h');
    setHash(testDb, seedImage(testDb, '/photos/missing.jpg', { missing: true }), 'm');

    expect(testDb.manager.images.findVisibleImageId('/photos/hidden.jpg', 'h')).toBeNull();
    expect(testDb.manager.images.findVisibleImageId('/Desktop/missing.jpg', 'm')).toBeNull();
  });
});

describe('DatabaseTagRepository.getTagsWithCounts', () => {
  let testDb: TestDb | null = null;

  afterEach(() => {
    testDb?.close();
    testDb = null;
  });

  it('excludes hidden and missing images from usage counts', () => {
    testDb = createTestDb();
    const visible = seedImage(testDb, '/photos/visible.jpg');
    const hidden = seedImage(testDb, '/photos/hidden.jpg', { hidden: true });
    const missing = seedImage(testDb, '/photos/missing.jpg', { missing: true });
    const tagId = Number(
      testDb.raw.prepare("INSERT INTO tags (name) VALUES ('kept')").run().lastInsertRowid,
    );
    const link = testDb.raw.prepare(
      "INSERT INTO image_tags (image_id, tag_id, source) VALUES (?, ?, 'user')",
    );
    [visible, hidden, missing].forEach((imageId) => link.run(imageId, tagId));

    expect(testDb.manager.tags.getTagsWithCounts()).toContainEqual(
      expect.objectContaining({ id: tagId, usage_count: 1 }),
    );
  });
});
