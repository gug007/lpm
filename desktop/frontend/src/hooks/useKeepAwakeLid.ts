import { useEffect, useState } from "react";
import { KeepAwakeLid } from "../../bridge/commands";
import { readLid, type Lid } from "../keepAwakeLid";

export interface LidReading {
  lid: Lid;
  onPower: boolean;
}

/** What closing the lid does to this computer, read each time `active` turns
 *  on; null until then. */
export function useKeepAwakeLid(active: boolean): LidReading | null {
  const [reading, setReading] = useState<LidReading | null>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    KeepAwakeLid().then(
      (raw: { onPower?: boolean } | null) =>
        live && setReading({ lid: readLid(raw), onPower: raw?.onPower !== false }),
      () => live && setReading({ lid: "unknown", onPower: true }),
    );
    return () => {
      live = false;
    };
  }, [active]);

  return reading;
}
