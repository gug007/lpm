import { LoaderCircle, X } from "lucide-react";
import { CheckIcon } from "../icons";
import {
  downloadDetail,
  downloadPercent,
  stepTitle,
  type StepState,
  type StepView,
} from "../../peer/serverSetup";

const TITLE_TONE: Record<StepState, string> = {
  todo: "text-[var(--text-muted)]",
  active: "font-medium text-[var(--text-primary)]",
  done: "text-[var(--text-secondary)]",
  skipped: "text-[var(--text-muted)]",
  failed: "font-medium text-[var(--accent-red-text)]",
};

function mark(state: StepState, waiting: boolean) {
  if (state === "done") {
    return (
      <span className="flex text-[var(--accent-green-text)]">
        <CheckIcon />
      </span>
    );
  }
  if (state === "failed") return <X size={12} className="text-[var(--accent-red-text)]" />;
  if (state === "active") {
    return waiting ? (
      <span className="h-2 w-2 rounded-full bg-[var(--accent-amber)]" />
    ) : (
      <LoaderCircle size={12} className="animate-spin text-[var(--accent-cyan)]" />
    );
  }
  return <span className="h-2 w-2 rounded-full border border-[var(--text-muted)] opacity-60" />;
}

// The setup's steps as they happen. `waiting` is a setup stopped on a question,
// whose current step is paused rather than spinning.
export function ServerSetupSteps({
  steps,
  host,
  waiting,
}: {
  steps: StepView[];
  host: string;
  waiting: boolean;
}) {
  return (
    <ol
      aria-label={`Setting up ${host}`}
      aria-live="polite"
      className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5"
    >
      {steps.map((view) => {
        const percent = downloadPercent(view);
        const detail = downloadDetail(view);
        const inline = view.step === "download" && view.state !== "done";
        return (
          <li key={view.step} data-step={view.step} data-state={view.state} className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="flex w-3 shrink-0 justify-center">{mark(view.state, waiting)}</span>
              <span className={`min-w-0 truncate ${TITLE_TONE[view.state]}`}>{stepTitle(view, host)}</span>
              {inline && detail && (
                <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">{detail}</span>
              )}
            </div>
            {percent != null && (
              <div
                role="progressbar"
                aria-label="Downloading lpm"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="ml-5 h-1 overflow-hidden rounded-full bg-[var(--bg-hover)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent-cyan)] transition-[width] duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
            )}
            {!inline && detail && (
              <p className="ml-5 text-[11px] leading-relaxed text-[var(--text-muted)]">{detail}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
