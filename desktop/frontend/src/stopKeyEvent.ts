import { EventsEmit, EventsOn } from "../bridge/runtime";

// A stop key reached an agent at work, said by the backend for its own
// terminals and by peer/stopKey.ts for a paired computer's.
const EVENT = "agent-stop-key";

export const emitStopKey = (terminalId: string) => EventsEmit(EVENT, { terminalId });

export function onStopKey(pressed: (terminalId: string) => void): () => void {
  return EventsOn(EVENT, (e: { terminalId?: unknown }) => {
    if (typeof e?.terminalId === "string") pressed(e.terminalId);
  });
}
