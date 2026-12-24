import { useEffect } from "react";
import { toast } from "../notifications/toast";
import { TakePeerRemovals } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { MACHINE as M } from "../machineWords";

async function sayRemovals() {
  const names = await TakePeerRemovals().catch(() => []);
  for (const name of names) {
    toast(`${name} removed ${M.thisMachine}`, {
      description: `Pair again from there to connect to it.`,
      event: "peers",
    });
  }
}

// Says when a paired machine removed this one, which drops it from here too
// (peerclient/removal.rs). Asked for once on opening, as one that did it while
// lpm was closed answers before this listens.
export function usePeerRemovedNotices(): void {
  useEffect(() => {
    const off = EventsOn("peer-removed-remotely", () => void sayRemovals());
    void sayRemovals();
    return off;
  }, []);
}
