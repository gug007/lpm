import { Check } from "lucide-react";
import type { Todo } from "../../conversation/types";

// Before each to-do: a check once done, a dot on the one the agent is on, a ring
// for the rest.
export function ConversationTodoMark({ state }: { state: Todo["state"] }) {
  if (state === "done") return <Check size={12} aria-hidden="true" className="shrink-0 text-[var(--accent-green-text)]" />;
  if (state === "active") return <span aria-hidden="true" className="mx-[2.5px] h-[7px] w-[7px] shrink-0 rounded-full bg-[var(--accent-blue)]" />;
  return <span aria-hidden="true" className="mx-px h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-[var(--text-muted)]" />;
}
