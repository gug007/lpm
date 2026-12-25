import { FolderIcon } from "../icons";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import type { ReviewScope } from "./ReviewScopeSwitch";

interface FilesAllCommittedProps {
  // How many files the last turn and the branch changed; null while unknown.
  counts: { turn: number | null; branch: number | null };
  onShow: (scope: ReviewScope) => void;
}

const SCOPES = [
  { scope: "turn", label: "Last turn" },
  { scope: "branch", label: "Branch" },
] as const;

/** The review with nothing uncommitted: where there still are changes to read. */
export function FilesAllCommitted({ counts, onShow }: FilesAllCommittedProps) {
  const others = SCOPES.filter(({ scope }) => (counts[scope] ?? 0) > 0);
  return (
    <div className="flex h-full items-center justify-center">
      <EmptyState
        icon={<FolderIcon />}
        title="No uncommitted changes"
        body={`Everything here is committed.${others.length > 0 ? " You can still review:" : ""}`}
      >
        {others.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {others.map(({ scope, label }) => (
              <button
                key={scope}
                type="button"
                onClick={() => onShow(scope)}
                className={`bg-[var(--bg-secondary)] ${BTN_SECONDARY_SM}`}
              >
                {label}
                <span className="ml-2 tabular-nums text-[var(--text-muted)]">{counts[scope]}</span>
              </button>
            ))}
          </div>
        )}
      </EmptyState>
    </div>
  );
}
