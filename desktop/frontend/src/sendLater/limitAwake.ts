import { create } from "zustand";
import { KeepAwakeSet, KeepAwakeState } from "../../bridge/commands";
import { keepAwakeNow, type KeepAwakeMode, type KeepAwakeNow } from "../keepAwake";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { stayAwakeUntil } from "./stayAwake";
import { MINUTE } from "./time";

// Keep awake started from a limit bar for what continues at the reset, and put
// back as it was when that is canceled.

interface Before {
  mode: KeepAwakeMode;
  endsAt: number | null;
  agentsAfter: boolean;
  // Until when the bar's button had it stay awake.
  until: number;
}

interface LimitAwakeState {
  // By the id of the prompt that waits for the reset.
  held: Record<string, Before>;
}

export const useLimitAwake = create<LimitAwakeState>(() => ({ held: {} }));

const MOVED_MS = 2 * MINUTE;

const read = async (): Promise<KeepAwakeNow | null> => keepAwakeNow(await KeepAwakeState().catch(() => null));

/** Keeps this machine awake until the prompt `id` goes out at `at`. */
export async function keepAwakeFor(id: string, at: number): Promise<void> {
  const before = await read();
  const after = await stayAwakeUntil(at);
  if (!before || after?.state.mode !== "timed" || after.endsAt === null) return;
  const held = { mode: before.state.mode, endsAt: before.endsAt, agentsAfter: before.state.agentsAfter, until: after.endsAt };
  useLimitAwake.setState((s) => ({ held: { ...s.held, [id]: held } }));
}

/** Keep awake goes back to what it was, unless it was changed since or another
 *  prompt still waits for a time it covers. */
async function putBack(before: Before, waiting: ScheduledPrompt[]): Promise<void> {
  const now = Date.now();
  if (waiting.some((item) => item.state === "scheduled" && item.dueAt > now && item.dueAt <= before.until)) return;
  const current = await read();
  if (current?.state.mode !== "timed" || Math.abs((current.endsAt ?? 0) - before.until) > MOVED_MS) return;
  const left = Math.ceil(((before.endsAt ?? 0) - now) / MINUTE);
  const timed = before.mode === "timed";
  await (timed && left > 0 ? KeepAwakeSet("timed", left) : KeepAwakeSet(timed ? (before.agentsAfter ? "agents" : "off") : before.mode)).catch(() => {});
}

// A prompt off the schedule before its time was canceled, wherever that was
// done; at its time it went out.
useSendLater.subscribe(({ items }, { items: were }) => {
  const { held } = useLimitAwake.getState();
  const gone = items === were ? [] : were.filter(({ id }) => held[id] && !items.some((item) => item.id === id));
  for (const { id, dueAt } of gone) {
    const { [id]: before, ...rest } = useLimitAwake.getState().held;
    useLimitAwake.setState({ held: rest });
    if (dueAt > Date.now()) void putBack(before, items);
  }
});
