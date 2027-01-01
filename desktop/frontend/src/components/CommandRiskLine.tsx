import { useMemo } from "react";
import { TriangleAlert } from "lucide-react";
import { commandRisk } from "./terminal/commandDetect";

/** Over the answers to a command that deserves a second look: why. */
export function CommandRiskLine({ command, compact = false }: { command: string | undefined; compact?: boolean }) {
  const risk = useMemo(() => (command ? commandRisk(command) : null), [command]);
  if (!risk) return null;
  return (
    <div
      className={`flex items-center text-[var(--accent-amber-text)] ${compact ? "gap-1.5 text-[11px] leading-[15px]" : "gap-[7px] text-[13px] leading-[18px]"}`}
    >
      <TriangleAlert size={compact ? 12 : 14} className="shrink-0" aria-hidden />
      {risk}
    </div>
  );
}
