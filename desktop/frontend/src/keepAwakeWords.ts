import { count } from "./count";
import {
  clock,
  heldFor,
  holdingAgents,
  holdingText,
  keepAwakePowerNote,
  span,
  waitingText,
  type KeepAwakeState,
} from "./keepAwake";
import { shortWhenLabel } from "./sendLater/time";

// Keep awake's sentences: the line under the menu's title, the cup's card, and
// the heads-up before it lets go.

/** A short line in runs, the `strong` ones set bold. */
export type KeepAwakeWords = Array<string | { strong: string }>;

const USUAL = "Sleeps on its usual schedule";
const AFTER = ", then while agents work";
const minutesLeft = (ms: number) => span(Math.max(1, Math.ceil(ms / 60_000)));

// "2 agents" bold and what they do after it, the count alone for the second kind.
function holdingWords(state: KeepAwakeState): KeepAwakeWords {
  const { working, waiting } = holdingAgents(state);
  const [n, unit, ...does] = holdingText(state).split(" ");
  const first = { strong: `${n} ${unit}` };
  if (working === 0 || waiting === 0) return [first, ` ${does.join(" ")}`];
  return [first, " working, ", { strong: String(waiting) }, " waiting for you"];
}

function afterAgents({ tailMinutes, sleepAfter }: KeepAwakeState): string {
  if (tailMinutes > 0) return ` · then ${span(tailMinutes)} more${sleepAfter ? ", then sleep" : ""}`;
  return sleepAfter ? " · then sleep" : " · can sleep when they finish";
}

function heldWords(state: KeepAwakeState): KeepAwakeWords | null {
  const what = heldFor(state);
  if (!what) return null;
  if (what === "a shared tab") return ["Held for a ", { strong: "shared tab" }, " while somebody is in it"];
  return ["Held for ", { strong: what }, " while it’s plugged in"];
}

/** The line under the menu's title: what holds it, and until when. */
export function keepAwakeSummary(
  state: KeepAwakeState,
  left: number | null,
  machine: string,
  now = Date.now(),
): KeepAwakeWords {
  const stopped = keepAwakePowerNote(state, machine);
  if (stopped) return [stopped];
  switch (state.mode) {
    case "off":
      return heldWords(state) ?? [USUAL];
    case "agents": {
      if (state.agents > 0) return [...holdingWords(state), afterAgents(state)];
      const [who, does] = waitingRuns(state);
      const can = state.sleepAfter ? "goes to sleep in" : "can sleep in";
      if (left !== null) return [...who, ` ${does} · ${can} `, { strong: clock(left) }];
      const held = heldWords(state);
      if (held) return held;
      return state.waiting > 0 ? [...who, ` ${does} · can sleep`] : ["Turns on when an agent starts"];
    }
    case "timed": {
      const ms = left ?? 0;
      return [
        "Until ",
        { strong: shortWhenLabel(now + ms, now) },
        ` · ${minutesLeft(ms)} left${state.agentsAfter ? AFTER : ""}`,
      ];
    }
    default:
      return ["Until you turn it off or quit lpm"];
  }
}

// Who is left once no agent holds it: those that wait and don't count, if any.
function waitingRuns({ waiting }: KeepAwakeState): [KeepAwakeWords, string] {
  if (waiting === 0) return [["Agents"], "finished"];
  const [n, unit, ...does] = waitingText(waiting).split(" ");
  return [[{ strong: `${n} ${unit}` }], does.join(" ")];
}

/** The sentence on the cup's card, saying what holds and until when. */
export function keepAwakeLine(state: KeepAwakeState, left: number | null, now = Date.now()): string {
  switch (state.mode) {
    case "off":
      return `${USUAL}.`;
    case "agents": {
      if (state.agents > 0) return `${holdingText(state)}. ${afterLast(state)}`;
      const waits = state.waiting > 0 ? `${waitingText(state.waiting)}.` : null;
      if (left !== null) {
        const ends = `${state.sleepAfter ? "Goes to sleep" : "Can sleep"} in ${clock(left)}`;
        return waits ? `${waits} ${ends} unless you answer.` : `Agents finished. ${ends} unless another one starts.`;
      }
      if (waits) return `${waits} Stays awake once ${state.waiting === 1 ? "it" : "one"} works again.`;
      return "No agent is working. Stays awake when the next one starts.";
    }
    case "timed": {
      const ms = left ?? 0;
      return `Awake until ${shortWhenLabel(now + ms, now)} · ${minutesLeft(ms)} left${state.agentsAfter ? AFTER : ""}.`;
    }
    default:
      return "Awake until you turn it off.";
  }
}

function afterLast({ tailMinutes, sleepAfter }: KeepAwakeState): string {
  if (tailMinutes > 0) {
    return `Stays awake ${span(tailMinutes)} after the last one finishes${sleepAfter ? ", then goes to sleep" : ""}.`;
  }
  return `${sleepAfter ? "Goes to" : "Can"} sleep as soon as the last one finishes.`;
}

/** What Off means in the menu: something else may still keep it awake. */
export function offDetail(state: KeepAwakeState): string {
  const what = state.mode === "off" ? heldFor(state) : null;
  if (!what) return USUAL;
  return `Only ${what} keeps it awake`;
}

/** What comes five minutes before it lets go, as the computer it is on says it. */
export interface KeepAwakeEnding {
  reason?: string;
  endsIn?: number;
  /** At work then, not counting those waiting for an answer. */
  agents?: number;
  waiting?: number;
}

/** What the heads-up says, for `machine` ("This Mac", or a connected one's name),
 *  as keepawake_headsup.rs says it to the phones. */
export function keepAwakeHeadsUp(
  machine: string,
  { reason, endsIn = 0, agents = 0, waiting = 0 }: KeepAwakeEnding,
): { title: string; description: string; wait: boolean } {
  const wait = reason === "timed" && agents > 0;
  const words = () => {
    if (wait) {
      return `The time you set is running out, and ${count(agents, "agent is", "agents are")} still working.`;
    }
    if (reason === "timed") return "The time you set is running out.";
    if (waiting > 0) return `The time after your agents is running out, and ${waitingText(waiting)}.`;
    return "Agents finished, and the time after them is running out.";
  };
  return {
    title: `${machine} can sleep in ${Math.max(1, Math.ceil(endsIn / 60_000))} min`,
    description: words(),
    wait,
  };
}
