import { count } from "../count";

interface KeepBranchBoxProps {
  branch: string;
  // What the project that has the branch is called.
  keeper: string;
  // Its commits found nowhere else.
  commits: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

// Deleting a worktree's folder without the branch lpm made for it.
export function KeepBranchBox({ branch, keeper, commits, checked, onChange }: KeepBranchBoxProps) {
  const what =
    commits > 0 ? `${count(commits, "commit", "commits")} found nowhere else` : "The branch and its commits";
  const stay = checked ? (commits === 1 ? "stays" : "stay") : "would stay";
  return (
    <label className="mt-3 flex cursor-pointer gap-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-[12px] leading-snug">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3 w-3 shrink-0 accent-[var(--accent-blue)]"
      />
      <span className="min-w-0 break-words text-[var(--text-secondary)]">
        <span className="font-medium text-[var(--text-primary)]">
          Keep its branch <span className="font-mono">{branch}</span>
        </span>
        <br />
        {what} {stay} in {keeper}.
      </span>
    </label>
  );
}
