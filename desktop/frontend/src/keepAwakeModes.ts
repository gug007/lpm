import { count } from "./count";
import { holdingAgents, keepAwakePowerNote, keepAwakeStopped, type KeepAwakeMode, type KeepAwakeState } from "./keepAwake";
import { shortWhenLabel } from "./sendLater/time";

// Keep awake's modes as the menu and Settings name them, and what a paused one says.

export const KEEP_AWAKE_LABELS: Record<KeepAwakeMode, string> = {
  off: "Off",
  agents: "While agents work",
  timed: "For a set time",
  always: "Until I turn it off",
};

/** What Settings offers. A set time is picked in the menu, so it's here only
 *  while one runs. */
export function modeChoices(mode: KeepAwakeMode): KeepAwakeMode[] {
  return mode === "timed" ? ["off", "agents", "timed", "always"] : ["off", "agents", "always"];
}

export function modeChoiceLabel(mode: KeepAwakeMode, endsAt: number | null, now: number): string {
  return mode === "timed" && endsAt !== null ? `Until ${shortWhenLabel(endsAt, now)}` : KEEP_AWAKE_LABELS[mode];
}

/** Where a set time is picked. The cup shows only while Keep awake is on here;
 *  otherwise its row is in More, or in the sidebar if it was moved there. */
export function setTimeHint({ inSidebar, cupShown }: { inSidebar: boolean; cupShown: boolean }): string {
  if (inSidebar) return "For a set time, use Keep awake at the bottom of the sidebar";
  return cupShown
    ? "For a set time, use the cup at the bottom of the sidebar"
    : "For a set time, use More › Keep awake at the bottom of the sidebar";
}

/** Why a mode that is on isn't holding, and what that leaves at risk; null while
 *  it holds. */
export function keepAwakePausedNote(state: KeepAwakeState, machine: string): string | null {
  if (!keepAwakeStopped(state)) return null;
  if (state.power === "failed") return keepAwakePowerNote(state, machine);
  const why = state.power === "low" ? `Battery at ${state.floor}% or less` : "On battery";
  const { working } = holdingAgents(state);
  const agents = working > 0 ? ` while ${count(working, "agent is", "agents are")} working` : "";
  return `${why}, so ${machine} can sleep${agents}.`;
}
