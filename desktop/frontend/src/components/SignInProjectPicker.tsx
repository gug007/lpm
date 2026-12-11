// The other projects whose agents may use a saved login too.
export function SignInProjectPicker({
  projects,
  nameOf,
  picked,
  onChange,
  disabled,
}: {
  projects: string[];
  /** A project as the sidebar names it. */
  nameOf: (project: string) => string;
  picked: string[];
  onChange: (picked: string[]) => void;
  disabled: boolean;
}) {
  if (projects.length === 0) {
    return <p className="text-[11px] text-[var(--text-muted)]">You have no other projects yet.</p>;
  }
  const toggle = (project: string) =>
    onChange(picked.includes(project) ? picked.filter((p) => p !== project) : [...picked, project]);
  return (
    <div className="flex max-h-24 shrink-0 flex-wrap gap-1.5 overflow-y-auto">
      {projects.map((project) => {
        const on = picked.includes(project);
        return (
          <button
            key={project}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => toggle(project)}
            className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
              on
                ? "border-[var(--accent-blue)] bg-[var(--accent-blue)]/15 text-[var(--text-primary)]"
                : "border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            {nameOf(project)}
          </button>
        );
      })}
    </div>
  );
}
