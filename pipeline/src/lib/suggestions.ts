import { DatabaseManager } from './db';
import { LRUCache } from 'lru-cache';
import { ImageSuggestion, BoardSuggestion } from 'shared';

/**
 * A board is suggested when its score is at least this and within
 * BOARD_MATCH_MARGIN of the best board's score. Tuned for CLIP ViT-B/32 on a
 * real library (leave-one-out): same recall and as few wrong boards as the old
 * 10-nearest-images vote on full boards, about twice the recall on boards of
 * 3 to 10 images, at the cost of more wrong boards on boards of 3.
 */
const BOARD_MATCH_MIN_SIMILARITY = 0.7;
const BOARD_MATCH_MARGIN = 0.03;
const MAX_BOARD_SUGGESTIONS = 5;

export class SuggestionEngine {
  private db: DatabaseManager;
  private embeddingCache: LRUCache<number, number[]>;

  constructor(db: DatabaseManager) {
    this.db = db;
    this.embeddingCache = new LRUCache({ max: 1000 });
  }

  async getEmbedding(imageId: number): Promise<number[]> {
    const cached = this.embeddingCache.get(imageId);
    if (cached) return cached;
    const embedding = this.db.vectors.getEmbedding(imageId);
    if (!embedding) return [];
    this.embeddingCache.set(imageId, embedding);
    return embedding;
  }

  dismissSuggestion(imageId: number, boardId: number): void {
    this.db.boards.dismissSuggestion(imageId, boardId);
  }

  /**
   * Boards to suggest for the given images, scored like the board page's
   * "Suggested to add" row: cosine similarity to the board's average image,
   * averaged over the given images. Leaves out a board when every given image
   * is already in it or has dismissed it.
   */
  async suggestBoardsForImages(imageIds: number[]): Promise<BoardSuggestion[]> {
    const embeddings: number[][] = [];
    for (const id of imageIds) {
      const emb = await this.getEmbedding(id);
      if (emb.length > 0) embeddings.push(emb);
    }
    if (embeddings.length === 0) return [];

    const settledByImage = imageIds.map(
      (id) =>
        new Set([
          ...this.db.boards.getImageBoards(id).map((board) => board.id),
          ...this.db.boards.getDismissedSuggestions(id).map((row) => row.tag_id),
        ]),
    );

    const candidates: BoardSuggestion[] = [];
    for (const board of this.db.boards.listBoards()) {
      if (settledByImage.every((settled) => settled.has(board.id))) continue;
      const centroid = await this.getCentroid(this.db.boards.getBoardImageIds(board.id));
      if (!centroid) continue;
      let total = 0;
      for (const emb of embeddings) total += this.cosineSimilarity(emb, centroid);
      const confidence = total / embeddings.length;
      if (confidence < BOARD_MATCH_MIN_SIMILARITY) continue;
      candidates.push({
        boardId: board.id,
        boardName: board.name,
        confidence,
        source: 'similarity',
      });
    }
    candidates.sort((a, b) => b.confidence - a.confidence);
    const best = candidates[0]?.confidence ?? 0;
    return candidates
      .filter((candidate) => candidate.confidence >= best - BOARD_MATCH_MARGIN)
      .slice(0, MAX_BOARD_SUGGESTIONS);
  }

  async generateImageSuggestionsForBoard(
    boardId: number,
    topK: number = 20,
    excludeIds: number[] = [],
  ): Promise<ImageSuggestion[]> {
    const boardImageIds = this.db.boards.getBoardImageIds(boardId);
    const centroid = await this.getCentroid(boardImageIds);
    if (!centroid) return [];

    const skipSet = new Set([
      ...boardImageIds,
      ...this.db.boards.getDismissedSuggestionsForBoard(boardId).map((r) => r.image_id),
      ...excludeIds,
    ]);

    const allRows = this.db.vectors.getVisibleEmbeddings();
    const scored: ImageSuggestion[] = [];
    for (const row of allRows) {
      if (skipSet.has(row.rowid)) continue;
      const sim = this.cosineSimilarity(centroid, row.embedding);
      scored.push({ imageId: row.rowid, confidence: sim });
    }
    scored.sort((a, b) => b.confidence - a.confidence);
    return scored.slice(0, topK);
  }

  /** Average embedding of the given images, or null if none has one. */
  private async getCentroid(imageIds: number[]): Promise<number[] | null> {
    const boardEmbeddings: number[][] = [];
    for (const id of imageIds) {
      const emb = await this.getEmbedding(id);
      if (emb.length > 0) boardEmbeddings.push(emb);
    }
    if (boardEmbeddings.length === 0) return null;

    const dim = boardEmbeddings[0].length;
    const centroid = new Array<number>(dim).fill(0);
    for (const emb of boardEmbeddings) {
      for (let d = 0; d < dim; d++) centroid[d] += emb[d];
    }
    for (let d = 0; d < dim; d++) centroid[d] /= boardEmbeddings.length;
    return centroid;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0,
      normA = 0,
      normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  close() {
    this.db.close();
  }
}
