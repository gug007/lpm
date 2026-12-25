import { ChevronRight } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { hasReadableLog } from "../checkLog";
import { checkProgress, checkTimeText } from "../checkTimes";
import { useSecondsClock } from "../hooks/useSecondsClock";
import type { PrCheck } from "../types";
import { CheckLogPanel } from "./CheckLogPanel";
import { checkStateIcon } from "./ChecksButton";
import { ContextMenuItem } from "./ui/ContextMenuItem";

interface CheckRowProps {
  projectPath: string;
  check: PrCheck;
  /** How many seconds it usually takes, when known. */
  usual?: number;
  /** Names its workflow too, in a list with more than one. */
  withWorkflow: boolean;
  logOpen: boolean;
  onToggleLog: () => void;
  onLeave: () => void;
}

export function CheckRow({ projectPath, check, usual, withWorkflow, logOpen, onToggleLog, onLeave }: CheckRowProps) {
  const now = useSecondsClock(check.state !== "pending");
  const readable = hasReadableLog(check);
  const showing = readable && logOpen;
  const progress = checkProgress(check, now, usual);
  const aside = [checkTimeText(check, now, usual), check.commit && `on ${check.commit}`].filter(Boolean).join(" · ");
  return (
    <div>
      <ContextMenuItem
        icon={checkStateIcon(check.state)}
        label={
          <>
            {check.name}
            {withWorkflow && check.workflow && (
              <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">{check.workflow}</span>
            )}
          </>
        }
        trailing={
          aside || readable ? (
            <span className="flex items-center gap-1">
              {aside && <span className="whitespace-nowrap text-[10px] tabular-nums text-[var(--text-muted)]">{aside}</span>}
              {readable && (
                <ChevronRight size={12} className={`shrink-0 transition-transform ${showing ? "rotate-90" : ""}`} />
              )}
            </span>
          ) : undefined
        }
        disabled={!check.url}
        title={readable ? (showing ? "Hide the log" : "Show why it failed") : check.url ? `Open ${check.name}` : undefined}
        onClick={() => {
          if (readable) return onToggleLog();
          onLeave();
          BrowserOpenURL(check.url);
        }}
      />
      {progress !== null && (
        <div aria-hidden className="mb-1.5 ml-8 mr-3 h-0.5 overflow-hidden rounded-full bg-[var(--bg-active)]">
          <div className="h-full rounded-full bg-[var(--accent-amber)]" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      {showing && <CheckLogPanel projectPath={projectPath} check={check} onOpenFull={onLeave} />}
    </div>
  );
}
