import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb, seedImage, type TestDb } from '../testing/test-db';

describe('DatabaseBoardRepository', () => {
  let testDb: TestDb | undefined;

  afterEach(() => {
    testDb?.close();
    testDb = undefined;
  });

  function setupBoard() {
    testDb = createTestDb();
    const boardId = Number(
      testDb.raw.prepare("INSERT INTO tags (name, category) VALUES ('Board', 'user')").run()
        .lastInsertRowid,
    );
    return { manager: testDb.manager, raw: testDb.raw, boardId };
  }

  it('reorders board image positions according to the supplied order', () => {
    const { manager, raw, boardId } = setupBoard();
    const first = seedImage(testDb!, '/library/first.jpg');
    const second = seedImage(testDb!, '/library/second.jpg');
    const third = seedImage(testDb!, '/library/third.jpg');
    const insert = raw.prepare(
      "INSERT INTO image_tags (image_id, tag_id, source, position) VALUES (?, ?, 'user', ?)",
    );
    insert.run(first, boardId, 2);
    insert.run(second, boardId, 1);
    insert.run(third, boardId, 0);

    manager.boards.reorderBoardImages(boardId, [second, first, third]);

    expect(
      raw
        .prepare('SELECT image_id, position FROM image_tags WHERE tag_id = ? ORDER BY position')
        .all(boardId),
    ).toEqual([
      { image_id: second, position: 0 },
      { image_id: first, position: 1 },
      { image_id: third, position: 2 },
    ]);
  });

  it('appends unique images after the highest existing board position', () => {
    const { manager, raw, boardId } = setupBoard();
    const existing = seedImage(testDb!, '/library/existing.jpg');
    const second = seedImage(testDb!, '/library/second.jpg');
    const third = seedImage(testDb!, '/library/third.jpg');
    raw
      .prepare(
        "INSERT INTO image_tags (image_id, tag_id, source, position) VALUES (?, ?, 'user', ?)",
      )
      .run(existing, boardId, 4);

    manager.boards.addImagesToBoard([second, third, second, existing], boardId);

    expect(
      raw
        .prepare('SELECT image_id, position FROM image_tags WHERE tag_id = ? ORDER BY position')
        .all(boardId),
    ).toEqual([
      { image_id: existing, position: 4 },
      { image_id: second, position: 5 },
      { image_id: third, position: 6 },
    ]);
  });

  it('preserves ordering and reports the visible total beyond one page', () => {
    const { manager, raw, boardId } = setupBoard();
    const ids = Array.from({ length: 5 }, (_, index) =>
      seedImage(testDb!, `/library/${index}.jpg`, {
        hidden: index === 3,
        missing: index === 4,
      }),
    );
    const insert = raw.prepare(
      "INSERT INTO image_tags (image_id, tag_id, source, position) VALUES (?, ?, 'user', ?)",
    );
    ids.forEach((id, position) => insert.run(id, boardId, position));

    expect(manager.boards.getBoardImageIdsPaged(boardId, 2, 0)).toEqual(ids.slice(0, 2));
    expect(manager.boards.countBoardImages(boardId)).toBe(3);
    expect(manager.boards.listBoards()[0].image_count).toBe(3);
  });

  it('excludes hidden and missing images from board counts', () => {
    const { manager, raw, boardId } = setupBoard();
    const visible = seedImage(testDb!, '/photos/visible.jpg');
    const hidden = seedImage(testDb!, '/photos/hidden.jpg', { hidden: true });
    const missing = seedImage(testDb!, '/photos/missing.jpg', { missing: true });
    const link = raw.prepare(
      "INSERT INTO image_tags (image_id, tag_id, source) VALUES (?, ?, 'user')",
    );
    [visible, hidden, missing].forEach((imageId) => link.run(imageId, boardId));

    expect(manager.boards.listBoards()).toContainEqual(
      expect.objectContaining({ id: boardId, image_count: 1 }),
    );
  });
});
