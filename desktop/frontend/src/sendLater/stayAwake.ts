import { KeepAwakeSet } from "../../bridge/commands";
import {
  keepAwakeNow,
  keepAwakePowerNote,
  keepAwakeStopped,
  MAX_MINUTES,
  type KeepAwakeNow,
  type KeepAwakeState,
} from "../keepAwake";
import { LID_UNKNOWN, type Lid } from "../keepAwakeLid";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { MINUTE } from "./time";

// A prompt goes out only from this machine, with lpm open and the machine awake
// at its time. What Send later says about that, and Keep awake started for it.

// A time this close needs no word: the machine is in use.
const SOON_MS = 30 * MINUTE;
// How late a prompt may still go out (GRACE_MS in send_later_model.rs), so how
// long past its time the machine stays awake.
const LATE_MS = 5 * MINUTE;

const minutesFor = (at: number, now: number) => Math.ceil((at + LATE_MS - now) / MINUTE);

/** What a prompt set for `at` needs said: "hold" when Keep awake can see it
 *  through, "say" when it can't, "stopped" when Keep awake is on for it but
 *  power stops it, null for nothing. It can't for a prompt that repeats, whose
 *  later times have no end to stay awake until. */
export type AwakeNeed = "hold" | "say" | "stopped" | null;

export function awakeNeed(awake: KeepAwakeNow | null, at: number, repeats: boolean, now: number): AwakeNeed {
  if (!awake || (!repeats && at - now < SOON_MS)) return null;
  const { state, endsAt } = awake;
  const lasts = state.mode === "always" || (state.mode === "timed" && !repeats && endsAt !== null && endsAt >= at);
  if (lasts) return keepAwakeStopped(state) ? "stopped" : null;
  return state.supported && !repeats && minutesFor(at, now) <= MAX_MINUTES ? "hold" : "say";
}

/** `peer`: the connected computer whose terminal the prompt goes to. */
export function needWords(repeats: boolean, peer: string | null): string {
  const needs = repeats
    ? `Skips any time ${MACHINE.thisMachine} is asleep or lpm is closed`
    : `Won't go out if ${MACHINE.thisMachine} is asleep or lpm is closed`;
  return peer ? `${needs}. ${peer} must be awake too.` : needs;
}

/** What still has to hold for Keep awake to last until then. */
export function heldWords(state: KeepAwakeState, lid: Lid | null, onPower: boolean): string {
  const open = lid === "sleeps" ? "lpm and the lid open" : "lpm open";
  const power = state.battery || lid === "none" ? "" : ", and leave it plugged in";
  const words = [`${MACHINE.ThisMachine} stays awake until then. Keep ${open}${power}.`];
  if (state.battery && !onPower) words.push(`On battery it stops at ${state.floor}%.`);
  if (lid === "unknown") words.push(LID_UNKNOWN);
  return words.join(" ");
}

/** Has this machine stay awake for a prompt set for `at`; how Keep awake is
 *  then, or null when that failed. */
export async function stayAwakeUntil(at: number): Promise<KeepAwakeNow | null> {
  try {
    const now = keepAwakeNow(await KeepAwakeSet("atLeast", minutesFor(at, Date.now())));
    const note = now && keepAwakePowerNote(now.state, MACHINE.thisMachine);
    if (note) toast.warning(`${MACHINE.ThisMachine} may sleep before the prompt goes out`, { description: note });
    return now;
  } catch (err) {
    toast.error(`Couldn't keep ${MACHINE.thisMachine} awake: ${String(err)}`);
    return null;
  }
}
