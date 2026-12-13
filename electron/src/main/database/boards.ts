import type { DatabaseManager, SuggestionEngine } from 'pipeline';
import { type Board, type Image, type ImagePage } from 'shared';

interface DatabaseBoardsDeps {
  requireDb(): DatabaseManager;
  fetchImagesByIdsInOrder(ids: number[]): Image[];
  invalidateMetadataCaches(): void;
  getSuggestionEngine(): SuggestionEngine;
}

export class DatabaseBoardsService {
  constructor(private readonly deps: DatabaseBoardsDeps) {}

  async getBoards(): Promise<Board[]> {
    return this.deps.requireDb().boards.listBoards();
  }

  async getBoard(boardId: number): Promise<Board | null> {
    return this.deps.requireDb().boards.getBoard(boardId);
  }

  async getBoardImages(
    boardId: number,
    limit?: number,
    offset: number = 0,
  ): Promise<ImagePage<Image>> {
    const repository = this.deps.requireDb().boards;
    const total = repository.countBoardImages(boardId);
    const ids = repository.getBoardImageIdsPaged(boardId, limit ?? total, offset);
    return { images: this.deps.fetchImagesByIdsInOrder(ids), total };
  }

  async reorderBoardImages(boardId: number, orderedImageIds: number[]): Promise<void> {
    this.deps.requireDb().boards.reorderBoardImages(boardId, orderedImageIds);
    this.deps.invalidateMetadataCaches();
  }

  async getBoardImageSuggestions(boardId: number, excludeIds: number[] = []): Promise<Image[]> {
    const suggestions = await this.deps
      .getSuggestionEngine()
      .generateImageSuggestionsForBoard(boardId, 20, excludeIds);
    if (suggestions.length === 0) return [];
    return this.deps.fetchImagesByIdsInOrder(suggestions.map((suggestion) => suggestion.imageId));
  }

  async addImageToBoard(imageId: number, boardId: number): Promise<void> {
    await this.addImagesToBoard([imageId], boardId);
  }

  async addImagesToBoard(imageIds: number[], boardId: number): Promise<void> {
    if (imageIds.length === 0) return;
    this.deps.requireDb().boards.addImagesToBoard(imageIds, boardId);
    this.deps.invalidateMetadataCaches();
  }

  async removeImageFromBoard(imageId: number, boardId: number): Promise<void> {
    this.deps.requireDb().boards.removeImageFromBoard(imageId, boardId);
    this.deps.invalidateMetadataCaches();
  }

  async createBoard(name: string): Promise<Board> {
    const board = this.deps.requireDb().boards.createBoard(name);
    return {
      ...board,
      image_count: 0,
      cover_image_id: null,
      cover_image_path: null,
      preview_image_paths: [],
    };
  }

  async renameBoard(boardId: number, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Board name cannot be empty');
    this.deps.requireDb().boards.renameBoard(boardId, trimmed);
    this.deps.invalidateMetadataCaches();
  }

  async deleteBoard(boardId: number): Promise<void> {
    this.deps.requireDb().boards.deleteBoard(boardId);
    this.deps.invalidateMetadataCaches();
  }
}
