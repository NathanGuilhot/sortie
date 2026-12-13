import { type EmbedderStatus, type SortieAPI } from 'shared';
import { invoke, invokeNone, invokeWithImageId, invokeWithUrl, subscribeEvent } from '../helpers';

export function createImageApi(): Pick<
  SortieAPI,
  | 'getImages'
  | 'getImage'
  | 'reshuffleImages'
  | 'query'
  | 'getEmbedderStatus'
  | 'onEmbedderStatus'
  | 'findSimilarImages'
  | 'getTagsWithCounts'
  | 'getOriginFacets'
  | 'onOriginBackfillComplete'
  | 'hideImage'
  | 'updateImageMetadata'
  | 'getLinkPreview'
  | 'fetchLinkPreview'
  | 'getSuggestions'
  | 'dismissSuggestion'
  | 'recomputeEmbedding'
  | 'getImageEditEligibility'
  | 'applyImageEdit'
> {
  return {
    getImageEditEligibility: (imageId) => invoke('getImageEditEligibility', { imageId }),
    applyImageEdit: (imageId, transform) => invoke('applyImageEdit', { imageId, transform }),
    getImages: (limit?: number, offset?: number) => invoke('getImages', { limit, offset }),
    getImage: (id: number) => invoke('getImage', { id }),
    reshuffleImages: () => invokeNone('reshuffleImages'),
    query: (query) => invoke('queryImages', query),
    getEmbedderStatus: (): Promise<EmbedderStatus> => invokeNone('getEmbedderStatus'),
    onEmbedderStatus: (callback: (status: EmbedderStatus) => void) =>
      subscribeEvent('embedderStatus', callback),
    findSimilarImages: (imageId: number, limit?: number) =>
      invoke('findSimilarImages', { imageId, limit }),
    getTagsWithCounts: () => invokeNone('getTagsWithCounts'),
    getOriginFacets: () => invokeNone('getOriginFacets'),
    onOriginBackfillComplete: (callback) => subscribeEvent('originBackfillComplete', callback),
    hideImage: (imageId: number) => invokeWithImageId('hideImage', imageId),
    updateImageMetadata: (imageId, metadata) =>
      invoke('updateImageMetadata', { imageId, metadata }),
    getLinkPreview: (url: string) => invokeWithUrl('getLinkPreview', url),
    fetchLinkPreview: (url: string) => invokeWithUrl('fetchLinkPreview', url),
    getSuggestions: (imageIds: number[]) => invoke('getSuggestions', { imageIds }),
    dismissSuggestion: (imageId: number, tagId: number) =>
      invoke('dismissSuggestion', { imageId, tagId }),
    recomputeEmbedding: (imageId: number) => invokeWithImageId('recomputeEmbedding', imageId),
  };
}
