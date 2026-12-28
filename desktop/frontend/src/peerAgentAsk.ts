import type { AgentDialog } from "./agentDialog";

// What a paired computer reads off one of its agents' screens for this Mac's
// sidebar: the question with its id, and the report it waits under. `dialog` is
// null when the screen shows no choice for the wait.
export interface PeerAsk {
  dialog: (AgentDialog & { id: string }) | null;
  key?: string;
  ts?: number;
  /** It takes an answer written here for one of the question's text boxes. */
  takesText?: boolean;
  /** It goes to another of a form's questions from here. */
  takesTabs?: boolean;
}

// What the paired computer says when the question moved on before the answer
// reached it: read the screen again rather than call it a failure.
const MOVED_ON = /changed|already answered|isn't on the screen/i;

export function askMovedOn(error: string): boolean {
  return MOVED_ON.test(error);
}

// The question to show from a read: one with choices this sidebar can offer.
export function shownAsk(ask: PeerAsk | null): (AgentDialog & { id: string }) | null {
  const dialog = ask?.dialog;
  return dialog && !dialog.mcpForm && ask.key ? dialog : null;
}
