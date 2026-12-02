import { dayLabel } from "../../conversation/rows";

// Where a day starts: "Today", "Yesterday", or the date.
export function ConversationDayDivider({ day }: { day: number }) {
  return (
    <h3 className="py-0.5 text-center text-[11px] font-semibold text-[var(--text-muted)]">{dayLabel(day)}</h3>
  );
}
