import { useEffect } from 'react';
import { useBoardStore } from '../stores/boardStore';
import { endDropToSave, useDropToSaveStore } from './dropToSave';

export function DropToSaveOverlay() {
  const active = useDropToSaveStore((s) => s.active);
  const boardId = useDropToSaveStore((s) => s.boardId);
  const boardName = useBoardStore((s) => s.boards.find((board) => board.id === boardId)?.name);

  useEffect(() => {
    if (!active) return;
    // A cancelled drag can end without a dragleave. The mouse only moves again once it is over.
    window.addEventListener('mousemove', endDropToSave, { once: true });
    return () => window.removeEventListener('mousemove', endDropToSave);
  }, [active]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 left-16 z-[90] p-2 animate-fade-in">
      <div className="h-full rounded-2xl border-2 border-dashed border-ink ring-2 ring-ink/10" />
      <div className="absolute bottom-14 left-1/2 -translate-x-1/2 rounded-full border border-gray-200/60 bg-white px-4 py-2 text-xs text-ink shadow-xl shadow-black/10">
        {boardId === null
          ? 'Drop to add to your gallery'
          : `Drop to add to ${boardName ?? 'this board'}`}
      </div>
    </div>
  );
}
