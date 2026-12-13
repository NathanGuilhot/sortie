import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb, seedImage, type TestDb } from '../testing/test-db';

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
