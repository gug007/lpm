import { useRef, type ReactNode } from "react";
import { NarrowTabContext, useIsNarrowTab } from "./narrowTab";

// The box each of the Skills tab's views fills, telling what's in it whether the
// tab is wide enough for a list and an editor side by side.
export function SkillsTabFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrowTab(ref);
  return (
    <NarrowTabContext.Provider value={narrow}>
      <div ref={ref} className="flex h-full min-h-0 flex-col bg-[var(--bg-primary)]">
        {children}
      </div>
    </NarrowTabContext.Provider>
  );
}
