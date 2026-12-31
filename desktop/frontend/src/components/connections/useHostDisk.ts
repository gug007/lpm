import { useEffect, useRef, useState } from "react";
import { PeerInvoke } from "../../../bridge/commands";
import { isLow, parseDiskSpace, type DiskSpace } from "../../diskSpace";
import { useSweep } from "../../hooks/useSweep";

// A server fills up over hours, not seconds.
const TIMING = { firstDelayMs: 0, everyMs: 5 * 60_000, focusThrottleMs: 60_000 };

/** A connected host's disk space, null while it's away or its lpm is too old to
 *  say. `cleanable` is true once it's low and its lpm can be cleaned up from here. */
export function useHostDisk(slug: string, connected: boolean): { disk: DiskSpace | null; cleanable: boolean } {
  const [disk, setDisk] = useState<DiskSpace | null>(null);
  const [answers, setAnswers] = useState(false);
  const low = !!disk && isLow(disk);

  const asked = connected ? slug : null;
  const shown = useRef(asked);
  useEffect(() => {
    shown.current = asked;
    setDisk(null);
  }, [asked]);
  useSweep(
    async () => {
      const space = await PeerInvoke(slug, "machine_disk_space", {}).then(parseDiskSpace, () => null);
      if (space && shown.current === slug) setDisk(space);
    },
    connected,
    TIMING,
    [slug],
  );

  useEffect(() => {
    setAnswers(false);
    if (!low) return;
    let current = true;
    PeerInvoke(slug, "disk_places", {})
      .then(() => current && setAnswers(true))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [slug, low]);

  return { disk, cleanable: low && answers };
}
