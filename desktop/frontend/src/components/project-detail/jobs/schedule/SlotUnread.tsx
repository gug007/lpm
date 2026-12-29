/** How many unread messages a slot's run left. */
export function SlotUnread({ count, className = "" }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span
      className={`shrink-0 rounded-full bg-[var(--accent-blue)] px-1 text-[10px] font-bold text-[var(--bg-primary)] ${className}`}
    >
      {count > 9 ? "9+" : count}
      <span className="sr-only"> new</span>
    </span>
  );
}
