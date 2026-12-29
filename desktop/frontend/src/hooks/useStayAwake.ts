import { useState } from "react";
import { keepAwakePowerNote } from "../keepAwake";
import { MACHINE } from "../machineWords";
import { awakeNeed, heldWords, needWords, stayAwakeUntil, type AwakeNeed } from "../sendLater/stayAwake";
import { useKeepAwakeLid } from "./useKeepAwakeLid";
import { useKeepAwakeSession } from "./useKeepAwakeSession";

interface Options {
  at: number;
  repeats: boolean;
  // The connected computer whose terminal the prompt goes to.
  peer: string | null;
  now: number;
}

export interface StayAwake {
  need: AwakeNeed;
  words: string;
  // Keep awake is to be started with the prompt.
  keep: boolean;
  setKeep: (keep: boolean) => void;
  // The prompt was set for `at`.
  scheduled: (at: number) => void;
}

// What Send later says about this machine being awake at a prompt's time, and
// Keep awake until then, started only once the prompt is set.
export function useStayAwake({ at, repeats, peer, now }: Options): StayAwake {
  const { state, endsAt } = useKeepAwakeSession(null);
  const [keep, setKeep] = useState(false);
  const lid = useKeepAwakeLid(keep);
  const awake = state && { state, endsAt };
  const need = awakeNeed(awake, at, repeats, now);

  const words = () => {
    if (state && need === "stopped") return keepAwakePowerNote(state, MACHINE.thisMachine) ?? "";
    if (state && need === "hold" && keep) return heldWords(state, lid?.lid ?? null, lid?.onPower ?? true);
    return needWords(repeats, peer);
  };

  return {
    need,
    words: words(),
    keep,
    setKeep,
    scheduled: (time) => {
      if (keep && awakeNeed(awake, time, repeats, Date.now()) === "hold") void stayAwakeUntil(time);
    },
  };
}
