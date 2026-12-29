import { useCallback, useEffect, useState } from "react";
import { ListAllJobs } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { errorText } from "../errorText";
import type { PeerStateShape } from "../peer/usePeerState";
import type { ScheduledJob } from "./useJobs";

// Every automation, here and on the connected computers, kept up to date while
// `visible`. `rows` is null until the first answer; `refreshKey` goes up with
// each one, for the pages that read an automation's runs.
export function useAllJobs(visible: boolean, peerState: PeerStateShape) {
  const [rows, setRows] = useState<ScheduledJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refetch = useCallback(async () => {
    try {
      const result = (await ListAllJobs()) as ScheduledJob[];
      setRows(Array.isArray(result) ? result : []);
      setError(null);
      setRefreshKey((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
      setRows((prev) => prev ?? []);
    }
  }, []);

  // A computer coming or going changes which copy of an automation shows, so a
  // gone one's row doesn't linger in place of this one's.
  const connectedPeers = peerState.peers
    .filter((p) => p.connected)
    .map((p) => p.slug)
    .join(" ");
  useEffect(() => {
    if (!visible) return;
    void refetch();
    const cancel = EventsOn("job-status", () => void refetch());
    // Read here, on a phone, from the CLI or on another computer: the dots clear
    // with the sidebar's.
    const cancelSeen = EventsOn("job-seen", () => void refetch());
    return () => {
      if (typeof cancel === "function") cancel();
      if (typeof cancelSeen === "function") cancelSeen();
    };
  }, [visible, refetch, connectedPeers]);

  return { rows, error, refreshKey, refetch };
}
