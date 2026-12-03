import { dayLabel } from "../../conversation/rows";
import { ConversationRule } from "./ConversationRule";

// Where a day starts: "Today", "Yesterday", or the date.
export function ConversationDayDivider({ day }: { day: number }) {
  return <ConversationRule label={dayLabel(day)} />;
}
