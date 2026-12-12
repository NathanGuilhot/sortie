import type { ReactNode } from 'react';
import { HeartIcon } from './icons';

interface MetadataEditorHeaderProps {
  isFavorite: boolean;
  onToggleFavorite: () => void;
  // The viewer's controls, so the panel and the viewer share one header row.
  toolbar?: ReactNode;
}

export function MetadataEditorHeader({
  isFavorite,
  onToggleFavorite,
  toolbar,
}: MetadataEditorHeaderProps) {
  return (
    <div className="sticky top-0 z-10 h-14 -mx-5 -mt-5 mb-2 pl-5 pr-6 bg-white flex items-center justify-between">
      <h2 className="text-base font-semibold text-gray-900">Details</h2>
      <div className="flex items-center gap-1">
        <button
          onClick={onToggleFavorite}
          className={`w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-200 ${
            isFavorite
              ? 'text-coral hover:text-coral/80 bg-coral/15'
              : 'text-gray-300 hover:text-coral hover:bg-coral/10'
          }`}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <HeartIcon
            className={`w-4 h-4 transition-transform duration-200 ${isFavorite ? 'scale-110' : 'scale-100'}`}
            filled={isFavorite}
          />
        </button>
        {toolbar}
      </div>
    </div>
  );
}
