import { EventsEmit, EventsOn } from "../../bridge/runtime";
import { REALM } from "../mirror";
import { useDictationStore, type DictationPhase } from "../store/dictation";
import { useTTSStore } from "../store/tts";

const EVENT = "dictation-listening";

const listening = (phase: DictationPhase) => phase === "connecting" || phase === "preparing" || phase === "recording";

function quiet(on: boolean): void {
  if (on) useTTSStore.getState().hold();
  else useTTSStore.getState().release();
}

/** Keeps a reading quiet while a take is on, in any message box and in Talk, so
 *  the microphone hears only the person speaking. The take may be in another of
 *  lpm's windows than the reading. */
export function initPauseForDictation(): void {
  useDictationStore.subscribe((s, prev) => {
    const on = listening(s.phase);
    if (on === listening(prev.phase)) return;
    quiet(on);
    EventsEmit(EVENT, { window: REALM.id, on });
  });
  EventsOn(EVENT, (told: { window: string; on: boolean }) => {
    if (told.window !== REALM.id) quiet(told.on);
  });
}
