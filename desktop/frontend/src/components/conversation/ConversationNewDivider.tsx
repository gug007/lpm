// Above what came in since the reader last looked.
export function ConversationNewDivider() {
  return (
    <div
      role="separator"
      aria-label="New since you last looked"
      className="flex items-center gap-2 text-[11px] font-semibold text-[var(--accent-blue)]"
    >
      <span className="h-px flex-1 bg-[var(--accent-blue)]" />
      New
    </div>
  );
}
