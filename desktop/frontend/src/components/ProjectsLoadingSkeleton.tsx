// The shape of a project page while the project list loads, held back a moment
// so a quick load never flashes it.
export function ProjectsLoadingSkeleton() {
  return (
    <div
      aria-hidden
      className="flex h-full flex-col gap-4 px-6 pb-6 pt-4 animate-[terminal-drop-fade-in_200ms_ease-out_300ms_both]"
    >
      <div className="flex items-center gap-2">
        <div className="h-3.5 w-36 rounded bg-[var(--bg-hover)]" />
        <div className="ml-auto h-7 w-20 rounded-md bg-[var(--bg-hover)]" />
        <div className="h-7 w-16 rounded-md bg-[var(--bg-hover)]" />
      </div>
      <div className="flex gap-1.5">
        <div className="h-6 w-20 rounded-md bg-[var(--bg-hover)]" />
        <div className="h-6 w-16 rounded-md bg-[var(--bg-hover)]" />
        <div className="h-6 w-24 rounded-md bg-[var(--bg-hover)]" />
      </div>
      <div className="min-h-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40" />
    </div>
  );
}
