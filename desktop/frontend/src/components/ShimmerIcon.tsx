import type { ReactNode } from "react";

const COPIES = 6;

/** A working agent's icon, cycling through the shimmer's palette: one copy of
 *  it per colour, cross-faded (`.shimmer-icon`). */
export function ShimmerIcon({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`shimmer-icon ${className}`}>
      {Array.from({ length: COPIES }, (_, i) => (
        <span key={i} aria-hidden={i > 0 || undefined}>
          {children}
        </span>
      ))}
    </span>
  );
}
