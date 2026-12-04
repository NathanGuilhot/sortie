import type { Image } from 'shared';
import { useImageStore } from '../stores/imageStore';
import { MetadataModal } from './MetadataModal';

export function ImageViewerModal({ images }: { images?: Image[] }) {
  const selectedImage = useImageStore((s) => s.selectedImage);
  const viewerBackStack = useImageStore((s) => s.viewerBackStack);
  const viewerForwardStack = useImageStore((s) => s.viewerForwardStack);
  const closeImageViewer = useImageStore((s) => s.closeImageViewer);
  const navigateImageViewer = useImageStore((s) => s.navigateImageViewer);
  const goBackImageViewer = useImageStore((s) => s.goBackImageViewer);
  const goForwardImageViewer = useImageStore((s) => s.goForwardImageViewer);

  if (!selectedImage) return null;
  return (
    <MetadataModal
      image={selectedImage}
      images={images}
      onClose={closeImageViewer}
      onNavigate={navigateImageViewer}
      onBack={goBackImageViewer}
      onForward={goForwardImageViewer}
      canGoBack={viewerBackStack.length > 0}
      canGoForward={viewerForwardStack.length > 0}
    />
  );
}
