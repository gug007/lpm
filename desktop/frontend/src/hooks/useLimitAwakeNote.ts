import { keepAwakePowerNote, keepAwakeStopped } from "../keepAwake";
import { MACHINE } from "../machineWords";
import { peerSlugOf } from "../peer/markers";
import { useLimitAwake } from "../sendLater/limitAwake";
import { awakeNeed, heldWords } from "../sendLater/stayAwake";
import { useKeepAwakeLid } from "./useKeepAwakeLid";
import { useKeepAwakeSession } from "./useKeepAwakeSession";
import { usePeerAlias } from "./usePeerAlias";

export interface LimitAwakeNote {
  words: string;
  // It still needs doing something about; else it says what was done.
  warns: boolean;
  // Keep awake can see it through.
  offers: boolean;
}

/** What the limit bar says about this machine being awake when the prompt `id`
 *  goes out at `at`: null for a time close by, or one Keep awake covers anyway. */
export function useLimitAwakeNote(projectName: string, id: string, at: number, now: number): LimitAwakeNote | null {
  const { state, endsAt } = useKeepAwakeSession(null);
  const peer = usePeerAlias(peerSlugOf(projectName));
  const held = useLimitAwake((s) => id in s.held);
  const lid = useKeepAwakeLid(held);

  const need = awakeNeed(state && { state, endsAt }, at, false, now);
  if (!state) return null;
  if (need === "stopped") {
    return { words: keepAwakePowerNote(state, MACHINE.thisMachine) ?? "", warns: true, offers: false };
  }
  if (need) {
    const who = peer ? `${MACHINE.thisMachine} and ${peer}` : MACHINE.thisMachine;
    return { words: `Needs ${who} awake, with lpm open`, warns: true, offers: need === "hold" };
  }
  if (!held || at <= now || keepAwakeStopped(state)) return null;
  return { words: heldWords(state, lid?.lid ?? null, lid?.onPower ?? true), warns: false, offers: false };
}
