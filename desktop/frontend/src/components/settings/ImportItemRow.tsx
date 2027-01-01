import { ImportKeepChoice } from "./ImportKeepChoice";

// One thing in the chosen file: a project, a template, the to-dos. With `onReplace` it exists
// here already and has a choice to make.
export function ImportItemRow({
  name,
  detail,
  replace = false,
  onReplace,
}: {
  name: string;
  detail: string;
  replace?: boolean;
  onReplace?: (on: boolean) => void;
}) {
  return (
    <li className="flex min-h-9 items-center gap-2 py-1 pl-[11px] pr-1.5">
      <span className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]" title={name}>
        {name}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-muted)]" title={detail}>
        {detail}
      </span>
      {onReplace && <ImportKeepChoice name={name} replace={replace} onChange={onReplace} />}
    </li>
  );
}
