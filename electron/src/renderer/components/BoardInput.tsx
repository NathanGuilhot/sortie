import { useEffect, useCallback, useMemo, useState } from 'react';
import { WithContext as ReactTags, Tag as Chip } from 'react-tag-input';
import Fuse from 'fuse.js';
import { useBoardStore } from '../stores/boardStore';
import { AlertIcon } from './icons';

const KeyCodes = {
  comma: 188,
  enter: 13,
};

const delimiters = [KeyCodes.comma, KeyCodes.enter];

interface BoardInputProps {
  selectedBoards: string[];
  onChange: (boards: string[]) => void;
  placeholder?: string;
}

const CHIP_CLASS = 'bg-gray-100 hover:bg-gray-200 text-gray-700';

export function BoardInput({
  selectedBoards,
  onChange,
  placeholder = 'Add boards...',
}: BoardInputProps) {
  const { boards, fetchBoards } = useBoardStore();
  const [inputValue, setInputValue] = useState('');
  const [nearDuplicates, setNearDuplicates] = useState<string[]>([]);

  useEffect(() => {
    void fetchBoards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build suggestion objects with extra metadata encoded as strings
  const suggestions = useMemo(
    () =>
      boards.map((board) => ({
        id: board.id.toString(),
        text: board.name,
        className: '',
        imageCount: board.image_count.toString(),
      })),
    [boards],
  );

  // Fuse.js index for fuzzy matching
  const fuse = useMemo(
    () =>
      new Fuse(suggestions, {
        keys: ['text'],
        threshold: 0.4,
        distance: 100,
        includeScore: true,
        minMatchCharLength: 1,
      }),
    [suggestions],
  );

  // Tight fuse for near-duplicate detection
  const tightFuse = useMemo(
    () =>
      new Fuse(
        boards.map((b) => b.name),
        {
          threshold: 0.3,
          distance: 50,
          includeScore: true,
          minMatchCharLength: 2,
        },
      ),
    [boards],
  );

  const handleFilterSuggestions = useCallback(
    (query: string, suggestions: Chip[]) => {
      if (!query || query.length < 1) return suggestions;
      const results = fuse.search(query);
      return results.map((r) => r.item);
    },
    [fuse],
  );

  const renderSuggestion = useCallback((item: Chip, _query: string) => {
    const count = parseInt(item.imageCount || '0', 10);

    return (
      <div className="flex items-center justify-between w-full">
        <span className="truncate min-w-0">{item.text}</span>
        {count > 0 && (
          <span className="text-[10px] text-gray-400 ml-2 flex-shrink-0 tabular-nums">{count}</span>
        )}
      </div>
    );
  }, []);

  const handleInputChange = useCallback(
    (value: string) => {
      setInputValue(value);
      const trimmed = value.trim();
      if (!trimmed || trimmed.length < 2) {
        setNearDuplicates([]);
        return;
      }

      const lowerValue = trimmed.toLowerCase();
      const exactExists = boards.some((b) => b.name.toLowerCase() === lowerValue);

      if (!exactExists) {
        const results = tightFuse.search(trimmed);
        const close = results
          .filter((r) => (r.score ?? 1) < 0.3)
          .slice(0, 3)
          .map((r) => r.item);
        setNearDuplicates(close);
      } else {
        setNearDuplicates([]);
      }
    },
    [boards, tightFuse],
  );

  const handleDelete = useCallback(
    (index: number) => {
      onChange(selectedBoards.filter((_, i) => i !== index));
    },
    [selectedBoards, onChange],
  );

  const handleAddition = useCallback(
    (chip: Chip) => {
      const name = chip.text.trim();
      if (name && !selectedBoards.includes(name)) {
        onChange([...selectedBoards, name]);
      }
      setInputValue('');
      setNearDuplicates([]);
    },
    [selectedBoards, onChange],
  );

  const handleDrag = useCallback(
    (chip: Chip, currPos: number, newPos: number) => {
      const next = [...selectedBoards];
      next.splice(currPos, 1);
      next.splice(newPos, 0, chip.text);
      onChange(next);
    },
    [selectedBoards, onChange],
  );

  const handleChipClick = useCallback(
    (index: number) => {
      handleDelete(index);
    },
    [handleDelete],
  );

  const handlePickDuplicate = useCallback(
    (name: string) => {
      if (!selectedBoards.includes(name)) {
        onChange([...selectedBoards, name]);
      }
      setInputValue('');
      setNearDuplicates([]);
    },
    [selectedBoards, onChange],
  );

  return (
    <div className="board-input-wrapper">
      <ReactTags
        tags={selectedBoards.map((name) => ({ id: name, text: name, className: CHIP_CLASS }))}
        suggestions={suggestions as Chip[]}
        delimiters={delimiters}
        handleDelete={handleDelete}
        handleAddition={handleAddition}
        handleDrag={handleDrag}
        handleTagClick={handleChipClick}
        handleFilterSuggestions={handleFilterSuggestions}
        renderSuggestion={renderSuggestion}
        handleInputChange={handleInputChange}
        inputFieldPosition="inline"
        placeholder={placeholder}
        allowUnique={true}
        allowDragDrop={true}
        autocomplete={true}
        inline={true}
        allowDeleteFromEmptyInput={true}
        minQueryLength={1}
        classNames={{
          tags: 'flex flex-wrap gap-1.5 items-center',
          tagInput: 'inline-flex',
          tag: 'inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full transition-colors',
          remove: 'ml-0.5 text-gray-400 hover:text-gray-600 cursor-pointer transition-colors',
          suggestions:
            'absolute z-20 mt-1 bg-white rounded-xl border border-gray-200/60 shadow-xl shadow-black/5 overflow-hidden',
          activeSuggestion: 'bg-gray-50',
        }}
      />

      {nearDuplicates.length > 0 && inputValue.trim() && (
        <div className="mt-1.5 px-2.5 py-2 text-xs text-gray-600 bg-gray-50 rounded-lg border border-gray-200 flex items-start gap-1.5">
          <AlertIcon className="w-3.5 h-3.5 text-gray-400 mt-px flex-shrink-0" />
          <span>
            Similar:{' '}
            {nearDuplicates.map((name, i) => (
              <span key={name}>
                {i > 0 && ', '}
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handlePickDuplicate(name)}
                  className="font-medium underline decoration-gray-300 hover:text-gray-900 transition-colors"
                >
                  {name}
                </button>
              </span>
            ))}
          </span>
        </div>
      )}

      <style>{`
        .board-input-wrapper .ReactTags__tagInputField {
          background: rgb(249 250 251);
          border: 1px solid rgb(229 231 235);
          border-radius: 0.5rem;
          padding: 0.375rem 0.75rem;
          font-size: 0.875rem;
          color: rgb(17 24 39);
          width: 100%;
          margin-top: 0.375rem;
          outline: none;
          transition: all 0.2s;
        }
        .board-input-wrapper .ReactTags__tagInputField::placeholder {
          color: rgb(156 163 175);
        }
        .board-input-wrapper .ReactTags__tagInputField:focus {
          background: white;
          border-color: rgb(209 213 219);
        }
        .board-input-wrapper .ReactTags__suggestions ul {
          list-style: none;
          margin: 0;
          padding: 0.25rem 0;
        }
        .board-input-wrapper .ReactTags__suggestions li {
          padding: 0.375rem 0.75rem;
          font-size: 0.8125rem;
          color: rgb(75 85 99);
          cursor: pointer;
          transition: background-color 0.15s;
        }
        .board-input-wrapper .ReactTags__suggestions li:hover {
          background-color: rgb(249 250 251);
        }
        .board-input-wrapper .ReactTags__suggestions li mark {
          background: rgb(254 249 195);
          color: rgb(75 85 99);
          font-weight: 600;
          border-radius: 2px;
          padding: 0 1px;
        }
        .board-input-wrapper .ReactTags__activeSuggestion {
          background-color: rgb(249 250 251);
        }
        .board-input-wrapper .ReactTags__remove {
          border: none;
          background: none;
          font-size: 0;
          line-height: 0;
          padding: 0;
          margin-left: 2px;
          cursor: pointer;
        }
        .board-input-wrapper .ReactTags__remove::after {
          content: "\\00d7";
          font-size: 14px;
          line-height: 1;
          color: rgb(156 163 175);
          transition: color 0.15s;
        }
        .board-input-wrapper .ReactTags__remove:hover::after {
          color: rgb(75 85 99);
        }
      `}</style>
    </div>
  );
}
