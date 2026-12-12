import {
  type ClipEmbedder,
  classifyOrigin,
  type DatabaseManager,
  extractExif,
  extractPalette,
  type ProvenanceReader,
  type SuggestionEngine,
  loadImageInput,
  readFileEvidence,
  runWithConcurrency,
} from 'pipeline';
import type { Image, ImageOrigin, LinkPreview, OriginFacets, Tag, TagSuggestion } from 'shared';
import { fetchLinkPreview, hashUrl } from '../linkPreview';
import { MIME_TYPES } from '../database-helpers';
import fs from 'fs/promises';
import path from 'path';
import type { DatabaseDuplicateService } from './duplicates';
import { PathTaskQueue } from '../pathTaskQueue';

interface DatabaseImagesDeps {
  requireDb(): DatabaseManager;
  getEmbedder(): ClipEmbedder;
  getSuggestionEngine(): SuggestionEngine;
  analysis: Pick<DatabaseDuplicateService, 'refresh' | 'publish'>;
}

export interface AddImageOptions {
  invalidateCache?: boolean;
  /** Reuse a folder-scoped reader during scans. */
  provenance?: ProvenanceReader;
}

export interface AddImageResult {
  imageId: number;
  skipped: boolean;
}

export class DatabaseImagesService {
  private readonly imageCache = new Map<string, Image[]>();
  private readonly shuffledIdCache = new Map<string, number[]>();
  private readonly queue = new PathTaskQueue<AddImageResult>();

  constructor(private readonly deps: DatabaseImagesDeps) {}

  private shuffleInPlace<T>(items: T[]): void {
    for (let index = items.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
  }

  getOrBuildShuffledIds(cacheKey: string, loadIds: () => number[]): number[] {
    const cached = this.shuffledIdCache.get(cacheKey);
    if (cached) return cached;

    const ids = loadIds();
    this.shuffleInPlace(ids);
    this.shuffledIdCache.set(cacheKey, ids);
    return ids;
  }

  fetchImagesByIdsInOrder(ids: number[]): Image[] {
    return this.deps.requireDb().images.getImagesByIds(ids);
  }

  async getSuggestions(imageIds: number[]): Promise<TagSuggestion[]> {
    return this.deps.getSuggestionEngine().suggestBoardsForImages(imageIds);
  }

  async dismissSuggestion(imageId: number, tagId: number): Promise<void> {
    this.deps.getSuggestionEngine().dismissSuggestion(imageId, tagId);
  }

  async getImages(limit: number = 100, offset: number = 0): Promise<Image[]> {
    const db = this.deps.requireDb();
    const cacheKey = `images:${limit}:${offset}`;
    const cached = this.imageCache.get(cacheKey);
    if (cached) return cached;

    const allIds = this.getOrBuildShuffledIds('default', () => db.images.getVisibleImageIds());
    const pageIds = allIds.slice(offset, offset + limit);
    const images = this.fetchImagesByIdsInOrder(pageIds);
    this.imageCache.set(cacheKey, images);
    return images;
  }

  async getImage(id: number): Promise<Image | null> {
    return this.deps.requireDb().images.getImageById(id);
  }

  getImageIdByPath(filePath: string): number | null {
    return this.deps.requireDb().images.getImageIdByPath(filePath);
  }

  findVisibleImageId(filePath: string, fileHash: string): number | null {
    return this.deps.requireDb().images.findVisibleImageId(filePath, fileHash);
  }

  isKnownImagePath(filePath: string): boolean {
    return this.deps.requireDb().images.getImageScanState(filePath) !== null;
  }

  invalidateImageCache(): void {
    this.imageCache.clear();
    this.shuffledIdCache.clear();
  }

  invalidateMetadataCaches(): void {
    this.imageCache.clear();
    for (const key of Array.from(this.shuffledIdCache.keys())) {
      if (key !== 'default') {
        this.shuffledIdCache.delete(key);
      }
    }
  }

  reshuffle(): void {
    this.invalidateImageCache();
  }

  async hideImage(imageId: number): Promise<void> {
    this.deps.requireDb().folders.setImageHidden(imageId);
    this.invalidateImageCache();
  }

  async updateImageTags(imageId: number, tagNames: string[]): Promise<void> {
    this.deps.requireDb().tags.setUserTags(imageId, tagNames);
    this.invalidateMetadataCaches();
  }

  async updateImageMetadata(
    imageId: number,
    metadata: {
      description?: string;
      favorite?: boolean;
      captured_at?: string | null;
      city?: string | null;
      country?: string | null;
      website_link?: string | null;
    },
  ): Promise<void> {
    this.deps.requireDb().images.updateImageMetadata(imageId, metadata);
    this.invalidateMetadataCaches();
  }

  async setImageOrigin(imageId: number, origin: ImageOrigin): Promise<void> {
    this.deps.requireDb().images.setImageOrigin(imageId, {
      origin_kind: origin.kind,
      origin_domain: origin.domain,
      origin_at: origin.at,
      website_link: origin.url,
    });
    this.invalidateMetadataCaches();
  }

  async getLinkPreview(url: string): Promise<LinkPreview | null> {
    return this.deps.requireDb().images.getLinkPreview(hashUrl(url));
  }

  async fetchAndCacheLinkPreview(url: string): Promise<LinkPreview> {
    const preview = await fetchLinkPreview(url);
    this.deps.requireDb().images.saveLinkPreview(hashUrl(preview.url), preview);
    return preview;
  }

  async getAllTags(): Promise<Tag[]> {
    return this.deps.requireDb().tags.getAllTags() as Tag[];
  }

  async getOriginFacets(): Promise<OriginFacets> {
    return this.deps.requireDb().images.getOriginFacets();
  }

  async getTagsWithCounts(): Promise<Array<Tag & { usage_count: number }>> {
    return this.deps.requireDb().tags.getTagsWithCounts() as Array<Tag & { usage_count: number }>;
  }

  private isUnchangedScanComplete(
    state: ReturnType<DatabaseManager['images']['getImageScanState']>,
    stats: Awaited<ReturnType<typeof fs.stat>>,
  ): boolean {
    if (!state) return false;
    if (state.file_size !== Number(stats.size)) return false;
    if (state.file_mtime_ms === null) return false;
    if (Math.abs(state.file_mtime_ms - Number(stats.mtimeMs)) > 1) return false;

    return (
      state.file_hash !== null &&
      !!state.embedded &&
      state.palette_json !== null &&
      // NULL origin means this row still needs provenance classification.
      state.origin_kind !== null
    );
  }

  addImage(filePath: string, options: AddImageOptions = {}): Promise<AddImageResult> {
    const normalized = path.resolve(filePath);
    return this.queue.run(normalized, () => this.processImage(normalized, options));
  }

  private async processImage(filePath: string, options: AddImageOptions): Promise<AddImageResult> {
    const db = this.deps.requireDb();
    const normalizedPath = path.resolve(filePath);
    const fileName = path.basename(filePath);
    const analysis = await this.deps.analysis.refresh(normalizedPath);
    const stats = await fs.stat(filePath);
    const existingState = db.images.getImageScanState(normalizedPath);
    if (existingState && this.isUnchangedScanComplete(existingState, stats)) {
      db.images.clearMissingFlag(existingState.id);
      return { imageId: existingState.id, skipped: true };
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeType = MIME_TYPES[ext] || null;
    const loaded = await loadImageInput(filePath);

    const provenance = (
      options.provenance ? options.provenance.read(filePath) : readFileEvidence(filePath)
    ).catch((error) => {
      // Keep failures pending so a later scan can retry them.
      console.warn(`Failed to read provenance for ${filePath}:`, error);
      return null;
    });
    const [exifData, evidence] = await Promise.all([extractExif(filePath, loaded), provenance]);

    const origin = evidence
      ? classifyOrigin(evidence, {
          hasCameraExif: !!(exifData.cameraMake || exifData.cameraModel),
        })
      : null;

    const imageData: Omit<Image, 'id' | 'created_at' | 'modified_at'> = {
      file_path: normalizedPath,
      file_name: fileName,
      file_size: analysis.file_size,
      file_mtime_ms: analysis.file_mtime_ms,
      mime_type: mimeType,
      width: analysis.width ?? exifData.width,
      height: analysis.height ?? exifData.height,
      captured_at: exifData.capturedAt ? exifData.capturedAt.toISOString() : null,
      latitude: exifData.latitude,
      longitude: exifData.longitude,
      city: null,
      country: null,
      description: null,
      favorite: false,
      hidden: false,
      missing: false,
      camera_make: exifData.cameraMake,
      camera_model: exifData.cameraModel,
      aperture: exifData.aperture,
      iso: exifData.iso,
      exposure_time: exifData.exposureTime,
      focal_length: exifData.focalLength,
      file_hash: analysis.source_hash,
      dhash: null,
      origin_kind: origin?.kind ?? null,
      origin_domain: origin?.domain ?? null,
      origin_at: origin?.at ?? null,
      website_link: origin?.url ?? null,
    };

    const imageId = await this.deps.analysis.publish(normalizedPath, analysis, () => {
      const existing = existingState ? db.images.getImageById(existingState.id) : null;
      if (existing) {
        imageData.captured_at = existing.captured_at;
        imageData.latitude = existing.latitude;
        imageData.longitude = existing.longitude;
      }
      return db.images.upsertImage(imageData).id;
    });
    if (imageId === null) throw new Error('The image could not be indexed.');

    const [embeddingResult, paletteResult] = await Promise.allSettled([
      Promise.resolve().then(() => this.deps.getEmbedder().embedImage(loaded)),
      extractPalette(loaded),
    ]);

    const current = await this.deps.analysis.refresh(normalizedPath);
    if (current.source_hash !== analysis.source_hash) {
      // The queued watcher pass will retry enrichment against the new revision.
      return { imageId, skipped: false };
    }
    if (embeddingResult.status === 'fulfilled') {
      try {
        db.vectors.insertEmbedding(imageId, embeddingResult.value);
      } catch (error) {
        console.error(`Failed to insert embedding for ${filePath}:`, error);
      }
    } else {
      console.error(`Failed to generate embedding for ${filePath}:`, embeddingResult.reason);
    }

    if (paletteResult.status === 'fulfilled') {
      try {
        db.palettes.insertPalette(imageId, paletteResult.value);
      } catch (error) {
        console.error(`Failed to insert palette for ${filePath}:`, error);
      }
    } else {
      console.error(`Failed to extract palette for ${filePath}:`, paletteResult.reason);
    }

    if (options.invalidateCache !== false) {
      this.invalidateImageCache();
    }
    return { imageId, skipped: false };
  }

  async recheckExternalImageAvailability(): Promise<{ changed: number }> {
    const db = this.deps.requireDb();
    const rows = db.images.listImagesOutsideAnyFolder();

    let changed = 0;
    await runWithConcurrency(rows, 16, async (row) => {
      const nextMissing = (await pathExists(row.file_path)) ? 0 : 1;
      if (row.missing !== nextMissing) {
        db.images.setMissingFlag(row.id, !!nextMissing);
        changed += 1;
      }
    });

    if (changed > 0) this.invalidateImageCache();
    return { changed };
  }
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
