import type { ReactNode } from "react";
import type { PrCheckState } from "../types";
import { checkStateIcon } from "./ChecksButton";

/** One line of how a pull request stands: a check-state icon and what it stands
 *  for, larger in a dialog (`roomy`) than in the footer's card. */
export function PrMergeLine({
  state,
  roomy = false,
  className = "",
  children,
}: {
  state: PrCheckState;
  roomy?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex items-center gap-2 text-[var(--text-secondary)] ${roomy ? "text-[12px]" : "text-[11px]"} ${className}`}
    >
      {checkStateIcon(state, roomy ? 13 : 12)}
      <span className="truncate">{children}</span>
    </div>
  );
}
