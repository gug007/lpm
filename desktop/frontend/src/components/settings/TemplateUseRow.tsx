import type { TemplateProject } from "../../templateUse";
import { TickBox } from "../ui/TickBox";

export function TemplateUseRow({
  project,
  busy,
  onToggle,
}: {
  project: TemplateProject;
  busy: boolean;
  onToggle: () => void;
}) {
  const inRepo = project.uses === "repo";
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={!!project.uses}
      aria-busy={busy}
      disabled={inRepo}
      title={inRepo ? "Its folder's .lpm.yml adds it" : undefined}
      onClick={onToggle}
      className="flex w-full min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-[var(--text-primary)] outline-none hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)] disabled:cursor-default disabled:opacity-60"
    >
      <TickBox on={!!project.uses} />
      <span className="min-w-0 truncate">{project.label}</span>
      {inRepo && <span className="ml-auto shrink-0 font-mono text-[10.5px] text-[var(--text-muted)]">.lpm.yml</span>}
    </button>
  );
}
