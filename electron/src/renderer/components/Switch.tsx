interface SwitchProps {
  id?: string;
  /** null while the value is still loading: an empty track, never a guessed on/off. */
  checked: boolean | null;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** False jumps straight to the current value, e.g. right after a saved value loads. */
  animate?: boolean;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

/**
 * The on/off toggle from the folder cards (mint when on). Pair it with a
 * <label htmlFor={id}> so the label text toggles it too.
 */
export function Switch({ id, checked, onChange, disabled, animate = true, ...aria }: SwitchProps) {
  const pending = checked === null;
  const motion = animate ? 'duration-200 motion-reduce:transition-none' : 'transition-none';
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked ?? false}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      onClick={() => onChange(!checked)}
      {...aria}
      className={`relative flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${motion} focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
        pending ? 'bg-gray-200' : checked ? 'bg-mint' : 'bg-gray-300'
      } ${disabled && !pending ? 'opacity-50' : ''}`}
    >
      {!pending && (
        <span
          aria-hidden="true"
          className={`h-[1.125rem] w-[1.125rem] rounded-full bg-white shadow transition-transform ${motion} ${
            checked ? 'translate-x-[1.1875rem]' : 'translate-x-[0.1875rem]'
          }`}
        />
      )}
    </button>
  );
}
