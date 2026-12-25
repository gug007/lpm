import { useMemo } from "react";
import { listedMachines } from "../../../jobsMachines";
import { otherClock, type OtherClock } from "../../../hostClockNote";
import { LAST_ZONE, type HostZone } from "../../../hostZone";
import { MACHINE } from "../../../machineWords";
import type { JobHost } from "./useJobHost";

// The computer an automation runs on: whose clock its times are, and whose
// accounts can start it.
export interface JobComputer {
  // A connected computer's slug; null for this one.
  slug: string | null;
  name: string;
  // Whether it can be asked anything right now; undefined while that's unknown.
  reachable: boolean | undefined;
  // Its clock, when that isn't this computer's.
  clock?: OtherClock;
  // Where a date has to be over before it counts as past; absent = here. Until
  // the computer has told its zone, only one that's over everywhere does.
  dateZone?: HostZone;
}

export const THIS_COMPUTER: JobComputer = { slug: null, name: MACHINE.ThisMachineTitle, reachable: true };

// The first computer the automation lists is the one that runs it whenever it's
// on. One that lists none runs wherever it's saved.
export function useJobComputer(machines: string[], job: JobHost): JobComputer {
  const { host, peer, choices, myId, hostId } = job;
  const id = listedMachines(machines)[0] ?? hostId;
  return useMemo(() => {
    if (id ? id === myId : !host) return THIS_COMPUTER;
    const choice = choices.find((c) => c.id === id);
    if (choice) {
      const clock = otherClock(choice.label, choice.timeZone);
      return {
        slug: choice.slug ?? null,
        name: choice.label,
        reachable: !!choice.slug && choice.connected,
        clock,
        dateZone: choice.timeZone ? clock?.zone : LAST_ZONE,
      };
    }
    const name = peer?.alias || peer?.host || MACHINE.anotherMachine;
    const clock = otherClock(name, peer?.timeZone);
    return {
      slug: host ?? null,
      name,
      // Its own id is what this computer hears first about who it's paired with.
      reachable: myId ? !!host && !!peer?.connected : undefined,
      clock,
      dateZone: peer?.timeZone ? clock?.zone : LAST_ZONE,
    };
  }, [id, myId, host, peer, choices]);
}
