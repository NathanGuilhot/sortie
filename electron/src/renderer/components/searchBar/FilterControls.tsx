import type { ReactNode } from 'react';
import { HeartIcon } from '../icons';

export const filterInputClass =
  'px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:border-gray-300 outline-none transition-colors';

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

export function FavoritesFilterToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="flex items-center gap-1.5 cursor-pointer"
      title="Favorites only"
    >
      <div
        className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
          checked ? 'bg-coral' : 'bg-gray-200 hover:bg-gray-300'
        }`}
      >
        <HeartIcon
          className={`w-[11px] h-[11px] ${checked ? 'text-white' : 'text-gray-500'}`}
          filled={checked}
          strokeWidth={checked ? 0 : 2}
        />
      </div>
      <span className="text-xs text-gray-600">Favorites</span>
    </button>
  );
}
