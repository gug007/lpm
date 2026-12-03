import { teammateAccent, teammateName } from "../../conversation/teammates";
import type { TeammateMessage } from "../../conversation/types";

// A teammate's name, in its own colour.
export function ConversationTeammateName({ message, className }: { message: TeammateMessage; className: string }) {
  return (
    <span className={className} style={{ color: `var(--accent-${teammateAccent(message)}-text)` }}>
      {teammateName(message)}
    </span>
  );
}
