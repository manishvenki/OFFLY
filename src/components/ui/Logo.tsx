import { cn } from '@/lib/utils';

interface LogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
}

export function Logo({ size = 24, className, showWordmark = false }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="OFFLY logo"
      >
        <rect width="64" height="64" rx="14" className="fill-accent" />
        <rect
          x="15"
          y="15"
          width="34"
          height="34"
          rx="8"
          className="stroke-accent-fg"
          strokeWidth="6.5"
        />
        <rect x="24.5" y="29" width="15" height="6" rx="3" className="fill-accent-fg" />
      </svg>
      {showWordmark && (
        <span className="font-semibold tracking-[0.14em] text-text-primary text-[13px]">
          OFFLY
        </span>
      )}
    </span>
  );
}
