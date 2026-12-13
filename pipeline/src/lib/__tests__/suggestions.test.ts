import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLIP_EMBEDDING_DIM } from 'shared';
import { SuggestionEngine } from '../suggestions';
import { createTestDb, seedImage, type TestDb } from '../testing/test-db';

/** Unit vector at `angle` radians in the plane of the first two dimensions. */
function direction(angle: number): number[] {
  const vector = new Array<number>(CLIP_EMBEDDING_DIM).fill(0);
  vector[0] = Math.cos(angle);
  vector[1] = Math.sin(angle);
  return vector;
}

describe('SuggestionEngine board suggestions', () => {
  let t: TestDb;
  let engine: SuggestionEngine;

  function image(name: string, angle: number): number {
    const id = seedImage(t, `/photos/${name}.jpg`);
    t.manager.vectors.insertEmbedding(id, direction(angle));
    return id;
  }

  function board(name: string, imageIds: number[]): number {
    const { id } = t.manager.boards.createBoard(name);
    t.manager.boards.addImagesToBoard(imageIds, id);
    return id;
  }

  beforeEach(() => {
    t = createTestDb();
    engine = new SuggestionEngine(t.manager);
  });

  afterEach(() => {
    t.close();
  });

  it('ranks boards by similarity to their average image and keeps only those close to the best', async () => {
    const best = board('Best', [image('b1', 0.1), image('b2', 0.3)]);
    const close = board('Close', [image('c1', 0.25)]);
    board('Similar but clearly behind', [image('s1', 0.6)]);
    board('Far', [image('f1', Math.PI / 2)]);
    const saved = image('saved', 0.2);

    const suggestions = await engine.suggestBoardsForImages([saved]);

    expect(suggestions.map((s) => s.boardId)).toEqual([best, close]);
    expect(suggestions[0].confidence).toBeCloseTo(1, 5);
  });

  it('drops every board when even the best one is a weak match', async () => {
    board('Far', [image('f1', 1)]);
    const saved = image('saved', 0);

    expect(await engine.suggestBoardsForImages([saved])).toEqual([]);
  });

  it('agrees with the board page: a board suggested for an image suggests that image back', async () => {
    const boardId = board('Board', [image('b1', 0), image('b2', 0.2)]);
    const saved = image('saved', 0.1);
    image('elsewhere', Math.PI / 2);

    const [boardSuggestion] = await engine.suggestBoardsForImages([saved]);
    const [imageSuggestion] = await engine.generateImageSuggestionsForBoard(boardId);

    expect(boardSuggestion.boardId).toBe(boardId);
    expect(imageSuggestion).toEqual({ imageId: saved, confidence: boardSuggestion.confidence });
  });

  it('leaves out a board only once every image is already in it or dismissed it', async () => {
    const inBoard = image('in', 0);
    const dismissed = image('dismissed', 0);
    const boardId = board('Board', [image('b1', 0), inBoard]);
    engine.dismissSuggestion(dismissed, boardId);
    const fresh = image('fresh', 0);

    expect(await engine.suggestBoardsForImages([inBoard, dismissed])).toEqual([]);
    expect((await engine.suggestBoardsForImages([inBoard, fresh])).map((s) => s.boardId)).toEqual([
      boardId,
    ]);
  });

  it('suggests nothing for images without an embedding', async () => {
    board('Board', [image('b1', 0)]);
    const unembedded = seedImage(t, '/photos/unembedded.jpg');

    expect(await engine.suggestBoardsForImages([unembedded])).toEqual([]);
  });
});
