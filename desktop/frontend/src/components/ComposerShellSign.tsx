// Over a message that starts with "!", what the agent will do with it: run it
// as a shell command, as its own prompt says once the "!" is typed.
export function ComposerShellSign() {
  return (
    <span
      role="status"
      className="pointer-events-none absolute right-2 top-1.5 inline-flex h-6 items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--accent-pink)_14%,transparent)] px-2.5 font-sans text-[12px] font-semibold leading-none text-[var(--accent-pink-text)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-pink)_45%,transparent)]"
    >
      <span aria-hidden="true">!</span>
      Shell command
    </span>
  );
}
