interface LogoProps {
  className?: string;
  variant?: 'color' | 'mono';
  title?: string;
}

// Same artwork as electron/resources/brand/logo.svg and logo-mono.svg.
const COLORS = {
  back: '#C9B8E8',
  front: '#F4A896',
  sun: '#8BD4B8',
  spark: '#FAD06F',
};

export function Logo({ className, variant = 'color', title = 'Sortie' }: LogoProps) {
  const c = (part: keyof typeof COLORS) => (variant === 'mono' ? 'currentColor' : COLORS[part]);
  return (
    <svg
      className={className}
      viewBox="0 0 1024 1024"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
    >
      {variant === 'color' && <rect width={1024} height={1024} rx={180} ry={180} fill="#FFFFFF" />}
      <g
        transform="translate(142.16 463.24) scale(0.92)"
        fill="none"
        strokeWidth={44}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M544 372V150A130 130 0 0 1 804 150V372Z" stroke={c('back')} />
        <path d="M0 372V0A228 228 0 0 1 456 0V372Z" stroke={c('front')} />
        <circle cx={228} cy={66} r={76} stroke={c('sun')} />
        <path
          d="M696 -266L726.55 -200.55L792 -170L726.55 -139.45L696 -74L665.45 -139.45L600 -170L665.45 -200.55Z"
          fill={c('spark')}
          stroke={c('spark')}
          strokeWidth={22}
        />
      </g>
    </svg>
  );
}
