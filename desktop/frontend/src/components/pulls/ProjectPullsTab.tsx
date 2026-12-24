import { useCallback, useEffect, useMemo } from "react";
import { GitPullRequest, RefreshCw, TriangleAlert } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { useEventListener } from "../../hooks/useEventListener";
import { useGitChanged } from "../../hooks/useGitChanged";
import { useNow } from "../../hooks/useNow";
import { groupPulls, type ProjectPull, type ProjectPulls } from "../../pulls";
import { relativeAgo } from "../../relativeTime";
import { usePulls } from "../../store/pulls";
import { BTN_SECONDARY_SM, ICON_ACTION, TEXT_ACTION } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { PullGroupSection } from "./PullGroupSection";
import { PullsProblemNote } from "./PullsProblemNote";
import { PullsSkeleton } from "./PullsSkeleton";

interface ProjectPullsTabProps {
  projectName: string;
  projectRoot: string;
  visible: boolean;
  onRunCommand: (command: string) => void;
  onRead: (pull: ProjectPull) => void;
}

const MINUTE = 60_000;

/** Where every open pull request is, from one of them. */
function allPullsUrl({ pulls }: ProjectPulls): string {
  return pulls[0]?.url.replace(/\/pull\/\d+$/, "/pulls") ?? "";
}

// A project's open pull requests in a tab of its own, read when it's shown or
// come back to and never behind it.
export function ProjectPullsTab({ projectName, projectRoot, visible, onRunCommand, onRead }: ProjectPullsTabProps) {
  const entry = usePulls((s) => s.projects[projectName]);
  const load = usePulls((s) => s.load);
  const { list, error, loading = false, readAt = 0 } = entry ?? {};
  const groups = useMemo(() => groupPulls(list?.pulls ?? []), [list]);
  useNow(visible && readAt > 0, MINUTE);

  const look = useCallback(() => {
    if (!document.hidden) void load(projectName, projectRoot);
  }, [load, projectName, projectRoot]);
  useEffect(() => {
    if (visible) look();
  }, [visible, look]);
  useEventListener("focus", look, window, visible);

  // No file list means the repository itself moved, which is when another
  // branch may have been checked out.
  const onGitChanged = useCallback((files: string[] | null) => files === null && look(), [look]);
  useGitChanged(projectRoot, onGitChanged, visible, { catchUp: false });

  const refresh = () => void load(projectName, projectRoot, true);
  const listed = !!list && !list.problem;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-primary)]">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-[var(--border)] py-2 pl-4 pr-3">
        <span className="text-[13px] font-medium text-[var(--text-primary)]">
          {listed && list.total > 0 ? `${list.total} open` : "Pull requests"}
        </span>
        <span className="ml-auto text-[12px] text-[var(--text-muted)]">
          {listed && `Updated ${relativeAgo(Math.floor(readAt / 1000))}`}
        </span>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh pull requests"
          title="Refresh"
          className={ICON_ACTION}
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : undefined} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {error && list && (
          <p role="alert" className="select-text px-4 pt-3 text-[12px] text-[var(--accent-red-text)]">
            Couldn't refresh. {error}
          </p>
        )}
        {!list && !error && <PullsSkeleton />}
        {!list && error && (
          <EmptyState icon={<TriangleAlert size={18} />} title="Couldn't read the pull requests" body={error}>
            <button type="button" onClick={refresh} disabled={loading} className={`${BTN_SECONDARY_SM} mt-3`}>
              Try again
            </button>
          </EmptyState>
        )}
        {list?.problem && <PullsProblemNote problem={list.problem} onRunCommand={onRunCommand} />}
        {listed && groups.length === 0 && (
          <EmptyState
            icon={<GitPullRequest size={18} />}
            title="No open pull requests"
            body="New ones show up here when you come back to this tab."
          />
        )}
        {listed &&
          groups.map((group) => (
            <PullGroupSection
              key={group.id}
              group={group}
              projectName={projectName}
              canCheckOut={list.canCheckOut}
              onRead={onRead}
            />
          ))}
        {listed && list.total > list.pulls.length && (
          <button
            type="button"
            onClick={() => BrowserOpenURL(allPullsUrl(list))}
            className={`${TEXT_ACTION} mx-2.5 mt-2`}
          >
            See all {list.total} on GitHub
          </button>
        )}
      </div>
    </div>
  );
}
