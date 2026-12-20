interface OvaiiSpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  label?: string;
  className?: string;
}

const SIZE_PX: Record<NonNullable<OvaiiSpinnerProps['size']>, number> = {
  xs: 16,
  sm: 24,
  md: 44,
  lg: 64,
};

export function OvaiiSpinner({
  size = 'md',
  tone = 'dark',
  label,
  className = '',
}: OvaiiSpinnerProps) {
  const px = SIZE_PX[size];
  const primaryStroke = tone === 'light' ? '#ffffff' : '#0a0a0a';
  const accentStroke = '#018849';
  const isCompact = size === 'xs' || size === 'sm';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading'}
      className={`inline-flex flex-col items-center justify-center bg-transparent select-none ${className}`}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible bg-transparent"
      >
        {/* Pure geometric OVAII letter O spinning 360 degrees */}
        <g className="animate-ovaii-o">
          <circle
            cx="32"
            cy="32"
            r="22"
            stroke={primaryStroke}
            strokeWidth={isCompact ? 8 : 7.5}
            strokeLinecap="round"
            strokeDasharray="104 34"
          />
          <circle
            cx="32"
            cy="32"
            r="22"
            stroke={accentStroke}
            strokeWidth={isCompact ? 8 : 7.5}
            strokeLinecap="round"
            strokeDasharray="20 118"
            strokeDashoffset="-111"
          />
        </g>
      </svg>

      {label ? (
        <span
          className={`mt-3 text-[11px] font-bold uppercase tracking-[0.18em] ${
            tone === 'light' ? 'text-neutral-300' : 'text-neutral-600'
          }`}
        >
          {label}
        </span>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );
}
