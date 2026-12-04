import { useEffect, useRef, useState } from 'react';
import type { SearchResult } from 'shared';
import { MasonryGrid } from '../components/MasonryGrid';
import { ImageViewerModal } from '../components/ImageViewerModal';
import { PrimaryButton } from '../components/screen';
import { onCollectionInvalidation } from '../collectionInvalidation';
import { useImageStore } from '../stores/imageStore';
import { useUIStore } from '../stores/uiStore';
import { pluralize } from '../lib/pluralize';
import { useArtTimeSelection } from './useArtTimeSelection';
import { ArtTimeSetup } from './ArtTimeSetup';
import { ArtTimeSlideshow } from './ArtTimeSlideshow';
import { startNewArtTimeSession } from './artTimeCommands';

type Step =
  | { kind: 'setup' }
  | { kind: 'session'; images: SearchResult[]; intervalSec: number }
  | { kind: 'done'; images: SearchResult[] };

export function ArtTimeScreen() {
  const selection = useArtTimeSelection();
  const [step, setStep] = useState<Step>({ kind: 'setup' });
  const handleEnd = (images: SearchResult[]) => setStep({ kind: 'done', images });
  const startNewSession = () => {
    selection.reshuffle();
    setStep({ kind: 'setup' });
  };

  useEffect(() =>
    startNewArtTimeSession.register(() => {
      if (step.kind === 'done') startNewSession();
    }),
  );

  return (
    <main className="flex-1 overflow-hidden">
      {step.kind === 'setup' && (
        <ArtTimeSetup
          selection={selection}
          onStart={() =>
            setStep({ kind: 'session', images: selection.deck, intervalSec: selection.intervalSec })
          }
        />
      )}
      {step.kind === 'session' && (
        <ArtTimeSlideshow images={step.images} intervalSec={step.intervalSec} onEnd={handleEnd} />
      )}
      {step.kind === 'done' && (
        <ArtTimeResults sessionImages={step.images} onNewSession={startNewSession} />
      )}
    </main>
  );
}

function ArtTimeResults({
  sessionImages,
  onNewSession,
}: {
  sessionImages: SearchResult[];
  onNewSession: () => void;
}) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState(sessionImages);
  const openImageViewer = useImageStore((s) => s.openImageViewer);
  const closeImageViewer = useImageStore((s) => s.closeImageViewer);
  const setFooterStatus = useUIStore((s) => s.setFooterStatus);

  useEffect(() => closeImageViewer, [closeImageViewer]);

  useEffect(() => {
    setFooterStatus(pluralize(images.length, 'image'));
    return () => setFooterStatus(null);
  }, [images.length, setFooterStatus]);

  // The modal reads its editor state from this list, so reload it after every
  // edit, hide or delete; a stale copy would save old values back.
  useEffect(
    () =>
      onCollectionInvalidation(async () => {
        const fresh = await Promise.all(
          sessionImages.map((image) => window.sortieAPI.getImage(image.id)),
        );
        setImages(fresh.filter((image): image is SearchResult => !!image && !image.hidden));
      }),
    [sessionImages],
  );

  return (
    <>
      <div ref={scrollContainerRef} className="h-full overflow-y-auto pt-6 pb-16">
        <div className="flex items-center gap-3 mb-5 px-4">
          <h1 className="flex-1 min-w-0 text-2xl font-semibold text-ink">
            Congrats! Session completed
          </h1>
          <PrimaryButton onClick={onNewSession}>New session</PrimaryButton>
        </div>
        <MasonryGrid
          images={images}
          scrollContainerRef={scrollContainerRef}
          onSelect={openImageViewer}
        />
      </div>
      <ImageViewerModal images={images} />
    </>
  );
}
