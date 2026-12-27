import { X } from "lucide-react";
import { clonePercent, countLabel, phaseInfo, type CloneProgress } from "../clone/cloneProgress";
import { useCloneRuns } from "../clone/cloneRuns";
import { remoteHost } from "../clone/gitRemote";
import { ProgressRing } from "./conversation/ProgressRing";
import { END_BUTTON_CLASS, ROW_BASE_CLASS } from "./sidebarRowClass";

function detail(progress: CloneProgress | null, url: string): string {
  if (!progress) return `Connecting to ${remoteHost(url) || "the repository"}…`;
  return [phaseInfo(progress.phase).title, countLabel(progress), progress.size, progress.speed].filter(Boolean).join(" · ");
}

// The project a clone is about to become, where its row will be: how far git
// has got, and a way to stop it.
export function SidebarCloneRow({ id }: { id: string }) {
  const run = useCloneRuns((s) => s.runs.find((r) => r.id === id));
  const cancel = useCloneRuns((s) => s.cancel);
  if (!run) return null;
  const { name } = run.request;
  const percent = clonePercent(run.progress);
  const said = run.cancelling ? "Stopping…" : percent === null ? "Cloning…" : `Cloning ${percent}%`;

  return (
    <div data-clone-row={name} title={detail(run.progress, run.request.url)} className={`${ROW_BASE_CLASS} pr-1.5!`}>
      <span
        role="progressbar"
        aria-label={`Cloning ${name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        className="-mx-[2.5px] flex h-5 shrink-0 items-center text-[var(--accent-cyan)]"
      >
        <ProgressRing share={(percent ?? 0) / 100} />
      </span>
      <span className="h-5 min-w-0 flex-1 truncate text-[var(--text-secondary)]">{name}</span>
      <span className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]">{said}</span>
      <button
        type="button"
        onClick={() => void cancel(id)}
        disabled={run.cancelling}
        aria-label={`Stop cloning ${name}`}
        title="Stop cloning and delete the partial folder"
        className={`${END_BUTTON_CLASS} -ml-2 shrink-0 disabled:opacity-40`}
      >
        <X size={13} aria-hidden />
      </button>
    </div>
  );
}
