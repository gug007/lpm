// Marks what the terminal runs in the composer's model menu, apart from the
// cursor, which only says what a switch would pick.
export function ComposerRunningTag() {
  return (
    <span className="shrink-0 rounded-full border border-[var(--accent-cyan)]/40 px-1.5 text-[10px] font-normal leading-[14px] text-[var(--accent-cyan-text)]">
      Running
    </span>
  );
}
