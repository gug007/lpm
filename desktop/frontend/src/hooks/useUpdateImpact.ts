import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { onStatusEntriesChange } from "../projectStatusEntries";
import { busyPlacesNow } from "../quitGuard";
import { fetchUpdateImpact, useUpdateImpactState } from "../store/updateImpact";
import type { UpdateImpact } from "../updateImpact";

/** A program starting in a terminal lpm runs itself sends no event, so look
 *  again now and then while the window is on screen. Pressing Update looks
 *  again anyway. */
const LOOK_AGAIN_MS = 60_000;
/** Agents change state in bursts; one look after they settle. */
const SETTLE_MS = 400;

function busyKey(): string {
  return busyPlacesNow()
    .map((place) => `${place.key}:${place.count}:${place.asking}`)
    .join("|");
}

/** What updating now would do, kept current while `enabled`: as soon as an
 *  agent starts, asks or finishes, an action starts or ends, or a terminal
 *  closes, and every little while for the rest. */
export function useUpdateImpact(enabled: boolean): UpdateImpact | null {
  const impact = useUpdateImpactState((s) => s.impact);

  useEffect(() => {
    if (!enabled) return;
    const look = () => void fetchUpdateImpact().catch(() => {});
    let settle: number | null = null;
    const soon = () => {
      if (settle !== null) return;
      settle = window.setTimeout(() => {
        settle = null;
        look();
      }, SETTLE_MS);
    };
    let key = busyKey();
    const offStatus = onStatusEntriesChange(() => {
      const next = busyKey();
      if (next === key) return;
      key = next;
      soon();
    });
    const offRuns = EventsOn("background-runs-changed", soon);
    const offTerminals = EventsOn("terminals-changed", soon);
    let timer: number | null = null;
    const poll = (visible: boolean) => {
      if (timer !== null) window.clearInterval(timer);
      timer = visible ? window.setInterval(look, LOOK_AGAIN_MS) : null;
    };
    const onVisibility = () => {
      const visible = document.visibilityState === "visible";
      poll(visible);
      if (visible) soon();
    };
    look();
    poll(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (settle !== null) window.clearTimeout(settle);
      poll(false);
      offStatus();
      offRuns();
      offTerminals();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  return enabled ? impact : null;
}
