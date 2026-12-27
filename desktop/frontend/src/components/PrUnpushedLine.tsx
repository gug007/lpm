import { useState } from "react";
import { ArrowUp, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { count } from "../count";
import { pullAndPush, pushBranch } from "../gitPushErrors";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

interface PrUnpushedLineProps {
  projectName: string;
  projectPath: string;
  branch: string;
  ahead: number;
  behind: number;
}

/** On the merge card: the commits a merge would leave out, and pushing them as
 *  the footer does, after a pull when origin has commits of its own. */
export function PrUnpushedLine({ projectName, projectPath, branch, ahead, behind }: PrUnpushedLineProps) {
  const [busy, setBusy] = useState(false);
  const syncs = behind > 0;
  const Icon = busy ? LoaderCircle : syncs ? RefreshCw : ArrowUp;
  const push = async () => {
    setBusy(true);
    const name = displayNameForProjectName(projectName, useAppStore.getState().projects);
    await (syncs ? pullAndPush(projectPath, branch) : pushBranch(projectPath, name, branch, ahead));
    setBusy(false);
  };
  return (
    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--accent-amber-text)]">
      <TriangleAlert size={12} className="shrink-0 text-[var(--accent-amber)]" />
      <span className="min-w-0 flex-1">{count(ahead, "commit", "commits")} not pushed yet won't be merged</span>
      <button
        type="button"
        onClick={() => void push()}
        disabled={busy}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-px text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
      >
        <Icon size={11} className={busy ? "animate-spin" : undefined} />
        {syncs ? "Sync" : "Push"}
      </button>
    </div>
  );
}
