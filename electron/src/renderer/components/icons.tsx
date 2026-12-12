import { createContext, useContext } from 'react';

type IconProps = {
  className?: string;
  /** Rendered size in px. Defaults to the `w-*` class in className. */
  size?: number;
};

/** Line weight in px for an icon drawn at `size` px. */
function lineWeight(size: number): number {
  if (size <= 14) return 1.25;
  if (size <= 20) return 1.5;
  if (size < 28) return 1.75;
  return 2;
}

const WIDTH_CLASS = /(?:^|\s)w-(?:\[(\d+(?:\.\d+)?)px\]|(\d+(?:\.\d+)?))(?=\s|$)/;

function sizeFromClass(className: string): number | undefined {
  const m = WIDTH_CLASS.exec(className);
  if (!m) return undefined;
  return m[1] ? Number(m[1]) : Number(m[2]) * 4;
}

// Stroke widths in viewBox units for the icon being drawn.
const UnitsContext = createContext({ line: 2, dot: 2.4, bigDot: 3 });

type StrokeIconProps = IconProps & {
  defaultClassName?: string;
  filled?: boolean;
  children: React.ReactNode;
};

function StrokeIcon({
  className,
  size,
  defaultClassName = 'w-4 h-4',
  filled = false,
  children,
}: StrokeIconProps) {
  const cls = className ?? defaultClassName;
  const px = size ?? sizeFromClass(cls) ?? 16;
  const line = (lineWeight(px) * 24) / px;
  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <UnitsContext.Provider value={{ line, dot: line * 1.2, bigDot: line * 1.5 }}>
        {children}
      </UnitsContext.Provider>
    </svg>
  );
}

/** A dot drawn as a round cap: line weight × 1.2 inside a shape, × 1.5 when free-standing. */
function Dot({ x, y, big = false }: { x: number; y: number; big?: boolean }) {
  const units = useContext(UnitsContext);
  return <path d={`M${x} ${y}h.01`} strokeWidth={big ? units.bigDot : units.dot} />;
}

export function SearchIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m15.95 15.95 4.55 4.55" />
    </StrokeIcon>
  );
}

export function BoardsIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-5 h-5" {...props}>
      <rect x="3.5" y="3.5" width="6.25" height="7" rx="2" />
      <rect x="3.5" y="15" width="6.25" height="5.5" rx="2" />
      <rect x="14.25" y="3.5" width="6.25" height="5.5" rx="2" />
      <rect x="14.25" y="13.5" width="6.25" height="7" rx="2" />
    </StrokeIcon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-5 h-5" {...props}>
      <rect x="4.5" y="10" width="15" height="10.5" rx="2.5" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
      <path d="M12 14v2.5" />
    </StrokeIcon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </StrokeIcon>
  );
}

export function GripIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      {[6, 12, 18].map((y) => [9, 15].map((x) => <Dot key={`${x}-${y}`} x={x} y={y} big />))}
    </StrokeIcon>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M16.25 4.25a2.47 2.47 0 0 1 3.5 3.5L8.7 18.8 4 20l1.2-4.7Z" />
      <path d="M14 6.5l3.5 3.5" />
      <path d="M13.5 20H20" />
    </StrokeIcon>
  );
}

export function FlipHorizontalIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 4v2M12 11v2M12 18v2" />
      <path d="M8.5 6.5 3 12l5.5 5.5Z" />
      <path d="M15.5 6.5 21 12l-5.5 5.5Z" />
    </StrokeIcon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 5.5v13M5.5 12h13" />
    </StrokeIcon>
  );
}

export function PaintbrushIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M8.94 11.1C5.26 11.67 4.41 16.48 5.33 20.93C7.52 18.88 12.33 18.74 12.9 15.06" />
      <path d="M8.94 11.1L11.77 8.27L15.73 12.23L12.9 15.06Z" />
      <path d="M12.69 9.19L17.35 4.53A1.5 1.5 0 0 1 19.47 6.65L14.81 11.31" />
    </StrokeIcon>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M9 6v12M15 6v12" />
    </StrokeIcon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M8 5.5v13l11-6.5Z" />
    </StrokeIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 12.5l4.5 4.5 9.5-10" />
    </StrokeIcon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M14.5 18 8.5 12l6-6" />
    </StrokeIcon>
  );
}

export function ExportIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" />
      <path d="M4 15.5V18a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-2.5" />
    </StrokeIcon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="m6 9.5 6 6 6-6" />
    </StrokeIcon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M20.5 12a8.5 8.5 0 1 1-8.5-8.5c2.4 0 4.65.95 6.35 2.6L20.5 8" />
      <path d="M20.5 3.5V8H16" />
    </StrokeIcon>
  );
}

export function FilterIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M3.5 4.5h17L14 12.5v5.5l-4 2v-7.5Z" />
    </StrokeIcon>
  );
}

export function PhotoIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
      <Dot x={8.75} y={8.75} />
      <path d="M7 20.5 14 12l6.5 5" />
    </StrokeIcon>
  );
}

const FOLDER_PATH =
  'M3.5 8A2.5 2.5 0 0 1 6 5.5h3.2a2 2 0 0 1 1.5.7L12 7.5h6a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18Z';

export function FolderIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d={FOLDER_PATH} />
    </StrokeIcon>
  );
}

export function FolderPlusIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-8 h-8" {...props}>
      <path d={FOLDER_PATH} />
      <path d="M12 11v6M9 14h6" />
    </StrokeIcon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M3.5 7.25h17" />
      <path d="M9 7.25V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2.25" />
      <path d="M5 7.25l1 11.4a2 2 0 0 0 2 1.85h8a2 2 0 0 0 2-1.85l1-11.4" />
    </StrokeIcon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </StrokeIcon>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M10.27 4.5 3.6 16.25A2.25 2.25 0 0 0 5.55 19.75h12.9a2.25 2.25 0 0 0 1.95-3.5L13.73 4.5a2 2 0 0 0-3.46 0Z" />
      <path d="M12 9.5v1.75" />
      <Dot x={12} y={15.5} />
    </StrokeIcon>
  );
}

export function DocumentIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M14 3.25H7A2.5 2.5 0 0 0 4.5 5.75v12.5A2.5 2.5 0 0 0 7 20.75h10a2.5 2.5 0 0 0 2.5-2.5v-9.5Z" />
      <path d="M9 11.5h4M9 16h6" />
    </StrokeIcon>
  );
}

/** The logo's sparkle, solid. Marks suggestions. */
export function SparkleIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path
        d="M12 3.5L14.7 9.3L20.5 12L14.7 14.7L12 20.5L9.3 14.7L3.5 12L9.3 9.3Z"
        fill="currentColor"
        stroke="none"
      />
    </StrokeIcon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 4.5v15M6 13.5l6 6 6-6" />
    </StrokeIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4.5 12h15M13.5 6l6 6-6 6" />
    </StrokeIcon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3.5v3M16 3.5v3M3.5 11h17" />
    </StrokeIcon>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M18.75 10.25c0 4.6-4.9 9.1-6.35 10.2a.7.7 0 0 1-.8 0c-1.45-1.1-6.35-5.6-6.35-10.2a6.75 6.75 0 0 1 13.5 0Z" />
      <circle cx="12" cy="10.25" r="2.25" />
    </StrokeIcon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-5 h-5" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11.5V16" />
      <Dot x={12} y={7.5} />
    </StrokeIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-5 h-5" {...props}>
      <path d="M10.59 5.91L10.6 3.62A8.5 8.5 0 0 1 13.4 3.62L13.41 5.91A6.25 6.25 0 0 1 16.57 7.74L18.56 6.59A8.5 8.5 0 0 1 19.96 9.02L17.98 10.17A6.25 6.25 0 0 1 17.98 13.83L19.96 14.98A8.5 8.5 0 0 1 18.56 17.41L16.57 16.26A6.25 6.25 0 0 1 13.41 18.09L13.4 20.38A8.5 8.5 0 0 1 10.6 20.38L10.59 18.09A6.25 6.25 0 0 1 7.43 16.26L5.44 17.41A8.5 8.5 0 0 1 4.04 14.98L6.02 13.83A6.25 6.25 0 0 1 6.02 10.17L4.04 9.02A8.5 8.5 0 0 1 5.44 6.59L7.43 7.74A6.25 6.25 0 0 1 10.59 5.91Z" />
      <circle cx="12" cy="12" r="3" />
    </StrokeIcon>
  );
}

/** Filled keeps the outline, so the heart stays the same size when favorited. */
export function HeartIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <StrokeIcon filled={filled} {...props}>
      <path d="M18.5 13.6c1.3-1.25 2.5-2.75 2.5-4.7A4.75 4.75 0 0 0 16.25 4.15c-1.5 0-2.6.45-4.25 1.9-1.65-1.45-2.75-1.9-4.25-1.9A4.75 4.75 0 0 0 3 8.9c0 1.95 1.2 3.45 2.5 4.7l6.5 6.25Z" />
    </StrokeIcon>
  );
}

export function DotsIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <Dot x={5.5} y={12} big />
      <Dot x={12} y={12} big />
      <Dot x={18.5} y={12} big />
    </StrokeIcon>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <StrokeIcon defaultClassName="w-8 h-8" {...props}>
      <path d="M12 6.5C10.6 5.2 8.4 4.5 6 4.5H5A1.5 1.5 0 0 0 3.5 6v10.5A1.5 1.5 0 0 0 5 18h1c2.4 0 4.6.7 6 2" />
      <path d="M12 6.5c1.4-1.3 3.6-2 6-2h1a1.5 1.5 0 0 1 1.5 1.5v10.5a1.5 1.5 0 0 1-1.5 1.5h-1c-2.4 0-4.6.7-6 2" />
      <path d="M12 6.5V20" />
    </StrokeIcon>
  );
}

export function ClipboardIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="9.5" y="9.5" width="11" height="11" rx="2.5" />
      <path d="M6 15A2.5 2.5 0 0 1 3.5 12.5V6A2.5 2.5 0 0 1 6 3.5h6.5A2.5 2.5 0 0 1 15 6" />
    </StrokeIcon>
  );
}

/** A 270° arc; pair it with `animate-spin`. */
export function SpinnerIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 5a7 7 0 1 1-7 7" />
    </StrokeIcon>
  );
}
