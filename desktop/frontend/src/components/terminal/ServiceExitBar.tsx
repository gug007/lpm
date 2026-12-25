import { PlayIcon, RefreshIcon, StopIcon } from "../icons";
import { useNow } from "../../hooks/useNow";
import { serviceCrashed, serviceExitText } from "../../serviceExit";
import { restartingText, type ServiceRestartState } from "../../serviceRestart";
import { useAppStore } from "../../store/app";
import { useServiceLogs } from "../../store/serviceLogs";
import { FixWithAgentButton } from "../FixWithAgentButton";
import { paneSessionText } from "../Pane";
import { serviceCrashPrompt } from "./serviceErrorPrompt";

interface ServiceExitBarProps extends ServiceRestartState {
  projectName: string;
  name: string;
  cmd?: string;
  sessionKey: string;
  exitCode: number | null;
  visible: boolean;
  onRestart: () => void;
}

const BAR_BUTTON =
  "flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]";

const TONE = {
  restarting: { dot: "bg-[var(--accent-amber)]", text: "text-[var(--accent-amber-text)]" },
  crashed: { dot: "bg-[var(--accent-red)]", text: "text-[var(--accent-red-text)]" },
  ended: { dot: "bg-[var(--text-muted)]", text: "text-[var(--text-secondary)]" },
};

// Under a service whose command has ended. The pane alone can't tell a crash
// from a server that is just quiet, so this says which, runs it again, and
// after a crash shows what it logged or hands that to an agent. While lpm is
// bringing it back, it counts down to the next try.
export function ServiceExitBar({
  projectName,
  name,
  cmd,
  sessionKey,
  exitCode,
  restarting,
  gaveUpAfter,
  visible,
  onRestart,
}: ServiceExitBarProps) {
  const crashed = serviceCrashed({ exited: true, exitCode });
  const errors = useServiceLogs((s) => s.counts[sessionKey]?.errors ?? 0);
  const filtered = useServiceLogs((s) => s.filter[sessionKey] === "error");
  const setFilter = useServiceLogs((s) => s.setFilter);
  const stopRestarting = useAppStore((s) => s.stopRestartingService);
  const now = useNow(visible && !!restarting, 1000);
  const tone = TONE[restarting ? "restarting" : crashed ? "crashed" : "ended"];
  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-[12px]"
    >
      <span className="flex min-w-0 max-w-full flex-auto items-baseline gap-2">
        <span className={`h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full ${tone.dot}`} />
        <span className={`min-w-0 break-words ${tone.text}`}>
          <span className="font-mono">{name}</span> {serviceExitText({ exitCode })}
          {restarting && <span aria-live="off">. {restartingText(restarting, now)}</span>}
          {gaveUpAfter && `. lpm started it again ${gaveUpAfter} times and it kept crashing`}
        </span>
      </span>
      {/* One flex item, so the buttons move under the message together. */}
      <span className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
        {crashed && errors > 0 && !filtered && (
          <button type="button" onClick={() => setFilter(sessionKey, "error")} className={BAR_BUTTON}>
            Show errors
            <span className="tabular-nums text-[var(--accent-red-text)]">{errors > 99 ? "99+" : errors}</span>
          </button>
        )}
        {crashed && (
          <FixWithAgentButton
            projectName={projectName}
            prompt={() => serviceCrashPrompt(name, cmd, exitCode, paneSessionText(sessionKey))}
            description={`Opens a new tab with ${name}'s errors`}
            side="top"
            className={BAR_BUTTON}
          />
        )}
        {restarting && (
          <button type="button" onClick={() => void stopRestarting(projectName, name)} className={BAR_BUTTON}>
            <StopIcon />
            Stop trying
          </button>
        )}
        <button type="button" onClick={onRestart} className={BAR_BUTTON}>
          {restarting ? <PlayIcon /> : <RefreshIcon />}
          {restarting ? "Start now" : "Restart"}
        </button>
      </span>
    </div>
  );
}
