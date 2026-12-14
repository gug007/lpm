"use client";

import { useRef, type ReactNode } from "react";
import { useOnScreen } from "./use-on-screen";

// The only part of the gutter tiles that needs the browser: it holds their
// float still while the hero is off screen.
export function HeroDriftPause({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { seen } = useOnScreen(ref);
  return (
    <div ref={ref} aria-hidden="true" data-drift-paused={seen ? undefined : ""} className={className}>
      {children}
    </div>
  );
}
