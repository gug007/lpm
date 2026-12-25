// A worktree started on an issue is named after it, and a second one on the same issue
// ends in a number: "#45 Cart badge keeps the old count 2".
const NUMBERED_ISSUE = /^(#\d+ .+)( \d+)$/;

/** A project's name in its sidebar row, cut short before the number that tells it apart. */
export function SidebarRowName({ name, className }: { name: string; className: string | null }) {
  const numbered = NUMBERED_ISSUE.exec(name);
  if (!numbered) return className ? <span className={className}>{name}</span> : name;
  return (
    <span className={`flex ${className ?? ""}`}>
      <span className="truncate">{numbered[1]}</span>
      <span className="shrink-0 whitespace-pre">{numbered[2]}</span>
    </span>
  );
}
