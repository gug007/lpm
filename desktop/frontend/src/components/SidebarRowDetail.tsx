import { CircleCheck, CircleDashed, CircleX, GitBranch, ListChecks, UserRound, UserRoundCheck, UserRoundX } from "lucide-react";
import type { ReactNode } from "react";
import { checksLabel, type ChecksVerdict } from "../prChecks";
import { reviewHover, reviewLabel } from "../prReview";
import { plural } from "../projectArchive";
import { relativeAgo, relativeTime } from "../relativeTime";
import {
  portsText,
  rowBranch,
  rowChecks,
  rowPr,
  rowReview,
  unpushed,
  versionText,
  type RowData,
} from "../sidebarRowDetails";
import type { RowDetail, SidebarRowLayout } from "../sidebarRowLayout";
import type { PrReview } from "../types";
import { RowLinkIcons } from "./RowLinkIcons";
import { SidebarRowPr } from "./SidebarRowPr";

// What the row already draws for itself, handed in rather than looked up.
export interface RowBuiltInNodes {
  alert?: ReactNode;
  status?: ReactNode;
  origin?: ReactNode;
  // The to-do count that lists them on hover; a plain count stands in elsewhere.
  todos?: ReactNode;
  // The About's link icons that open them; plain icons stand in elsewhere.
  links?: ReactNode;
  // Pull requests open on a click; the Row builder's copy draws them still.
  prOpens?: boolean;
}

export interface SidebarRowDetailProps {
  detail: RowDetail;
  data: RowData;
  layout: SidebarRowLayout;
  builtIns: RowBuiltInNodes;
  // A pull request at a line's right end reads as a small outlined chip.
  chip: boolean;
}

// Static on purpose: a spinner on every row would keep the window drawing.
const VERDICT_ICON: Record<ChecksVerdict, { Icon: typeof CircleX; color: string }> = {
  fail: { Icon: CircleX, color: "var(--accent-red)" },
  pending: { Icon: CircleDashed, color: "var(--accent-amber)" },
  pass: { Icon: CircleCheck, color: "var(--accent-green)" },
};

const REVIEW_ICON: Record<PrReview["state"], { Icon: typeof CircleX; color: string }> = {
  approved: { Icon: UserRoundCheck, color: "var(--accent-green)" },
  changes: { Icon: UserRoundX, color: "var(--accent-red)" },
  waiting: { Icon: UserRound, color: "var(--accent-amber)" },
};

/** One detail on a project's sidebar row, or nothing when it has none. */
export function SidebarRowDetail({ detail, data, layout, builtIns, chip }: SidebarRowDetailProps) {
  switch (detail) {
    case "alert":
    case "status":
    case "origin":
      return <>{builtIns[detail] ?? null}</>;
    case "branch": {
      const branch = rowBranch(data);
      return (
        <span className="inline-flex min-w-0 items-center gap-1" title={`On ${branch}`}>
          <GitBranch size={10} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{branch}</span>
        </span>
      );
    }
    case "changes": {
      const stats = data.stats;
      if (!stats) return null;
      const since = layout.changesSince === "branch" ? "since the branch started" : "since the last commit";
      return (
        <span
          className="shrink-0 tabular-nums"
          title={`${plural(stats.insertions, "line")} added, ${stats.deletions} removed ${since}`}
        >
          <span className="text-[var(--accent-green-text)]">+{stats.insertions}</span>{" "}
          <span className="text-[var(--accent-red-text)]">−{stats.deletions}</span>
        </span>
      );
    }
    case "files": {
      const files = data.stats?.files ?? 0;
      return <span className="shrink-0 tabular-nums">{plural(files, "file")}</span>;
    }
    case "commit": {
      const at = data.stats?.lastCommitAt ?? 0;
      return (
        <span className="shrink-0 tabular-nums" title={`Last commit ${relativeAgo(at)}`}>
          {relativeTime(at)}
        </span>
      );
    }
    case "version":
      return <span className="shrink-0">{versionText(data.stats?.version ?? "")}</span>;
    case "ports":
      return <span className="shrink-0 tabular-nums">{portsText(data.ports ?? [])}</span>;
    case "todos": {
      const n = data.todos?.length ?? 0;
      if (n === 0) return null;
      return (
        <>
          {builtIns.todos ?? (
            <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums" title={plural(n, "to-do")}>
              <ListChecks size={10} aria-hidden />
              {n}
            </span>
          )}
        </>
      );
    }
    case "links": {
      const links = data.links ?? [];
      if (links.length === 0) return null;
      return <>{builtIns.links ?? <RowLinkIcons links={links} named={layout.linkNames} />}</>;
    }
    case "ahead": {
      const n = unpushed(data.origin);
      return (
        <span className="shrink-0 tabular-nums" title={`${plural(n, "commit")} to push`}>
          ↑{n}
        </span>
      );
    }
    case "pr": {
      const pr = rowPr(data);
      if (!pr) return null;
      return <SidebarRowPr pr={pr} chip={chip} stateWord={layout.prStateWord} opens={!!builtIns.prOpens} />;
    }
    case "checks": {
      const summary = rowChecks(data);
      if (!summary) return null;
      const { Icon, color } = VERDICT_ICON[summary.verdict];
      return (
        <span className="inline-flex shrink-0 items-center" title={checksLabel(summary)}>
          <Icon size={11} style={{ color }} aria-label={checksLabel(summary)} />
        </span>
      );
    }
    case "review": {
      const review = rowReview(data);
      if (!review) return null;
      const { Icon, color } = REVIEW_ICON[review.state];
      return (
        <span className="inline-flex shrink-0 items-center" title={reviewHover(review)}>
          <Icon size={11} style={{ color }} aria-label={reviewLabel(review)} />
        </span>
      );
    }
  }
}
