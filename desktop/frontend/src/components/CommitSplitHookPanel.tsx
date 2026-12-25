import { useEffect, useRef } from "react";
import type { CommitSplit } from "../hooks/useCommitSplit";
import { CommitHookPanel } from "./CommitHookPanel";

interface CommitSplitHookPanelProps {
  split: CommitSplit;
  projectPath: string;
  /** Goes on from the stopped commit, that one without its hooks if asked. */
  onRetry: (andPush: boolean, skipHooks: boolean) => void;
}

/** Why a split stopped, under the commit a hook stopped, with the ways on. */
export function CommitSplitHookPanel({ split, projectPath, onRetry }: CommitSplitHookPanelProps) {
  const { stopped, fix, startFixing, clear } = split.hook;
  const ref = useRef<HTMLDivElement>(null);
  const failure = stopped?.failure;
  useEffect(() => {
    if (failure) ref.current?.scrollIntoView({ block: "nearest" });
  }, [failure]);
  if (!stopped) return null;
  return (
    <div ref={ref}>
      <CommitHookPanel
        failure={stopped.failure}
        place={{ root: projectPath, files: stopped.files }}
        commit={`commit ${split.landed + 1}`}
        busy={split.busy !== false}
        fix={fix}
        fixing={stopped.fixing}
        onFix={() => startFixing(true)}
        onRetry={() => onRetry(stopped.andPush, false)}
        onSkipHooks={() => onRetry(stopped.andPush, true)}
        onDismiss={clear}
      />
    </div>
  );
}
