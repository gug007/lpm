import { usePrefersReducedMotion } from "../stats/usePrefersReducedMotion";

const WIDTHS = ["w-56", "w-44", "w-64", "w-36"];

export function PullsSkeleton() {
  const pulse = usePrefersReducedMotion() ? "" : "animate-pulse";
  return (
    <div role="status" aria-label="Reading pull requests" className={`flex flex-col gap-5 px-4 py-5 ${pulse}`}>
      {WIDTHS.map((width) => (
        <div key={width} className="flex items-center gap-2.5">
          <span className="h-3.5 w-3.5 rounded-full bg-[var(--bg-hover)]" />
          <span className={`h-2.5 rounded-full bg-[var(--bg-hover)] ${width}`} />
        </div>
      ))}
    </div>
  );
}
