import type { ReactNode } from "react";
import { CoffeeIcon } from "./icons";

// The top of the Keep awake hover card: a cup that steams while the machine is held.
export function KeepAwakeCardTitle({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 font-semibold">
      <span className={active ? "flex text-[var(--accent-amber-text)]" : "flex text-[var(--text-muted)]"}>
        <CoffeeIcon awake={active} />
      </span>
      {children}
    </span>
  );
}
