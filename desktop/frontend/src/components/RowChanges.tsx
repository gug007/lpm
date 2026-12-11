import { plural } from "../projectArchive";
import type { RowStats } from "../sidebarRowDetails";
import type { ChangesSince } from "../sidebarRowLayout";

/** Lines a checkout adds and removes: "+128 −14". */
export function RowChanges({ stats, since }: { stats: RowStats; since: ChangesSince }) {
  const from = since === "branch" ? "since the branch started" : "since the last commit";
  return (
    <span
      className="shrink-0 tabular-nums"
      title={`${plural(stats.insertions, "line")} added, ${stats.deletions} removed ${from}`}
    >
      <span className="text-[var(--accent-green-text)]">+{stats.insertions}</span>{" "}
      <span className="text-[var(--accent-red-text)]">−{stats.deletions}</span>
    </span>
  );
}
