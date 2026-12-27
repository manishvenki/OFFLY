import { Logo } from './Logo';

export function SplashScreen() {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary text-text-primary"
      role="status"
      aria-label="Loading OFFLY"
    >
      <div className="animate-offly-logo flex flex-col items-center gap-5">
        <Logo size={64} />
        <div className="flex flex-col items-center gap-1.5">
          <h1 className="text-2xl font-semibold tracking-[0.28em]">OFFLY</h1>
          <p className="text-xs tracking-[0.16em] text-text-secondary uppercase">
            Less noise. More work.
          </p>
        </div>
        <div className="mt-2 h-[2px] w-32 overflow-hidden rounded-full bg-border">
          <div className="animate-offly-pulse-bar h-full w-full bg-text-primary" />
        </div>
      </div>
    </div>
  );
}
