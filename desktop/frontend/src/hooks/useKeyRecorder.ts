import { useEffect, useRef, type RefObject } from "react";
import { waitForKeys, type Recorder } from "../shortcutTrap";

/** Sends key presses to `recorder` while `recording`, as it is at each press.
 *  Returns the newest one, for whatever else ends the wait later on. */
export function useKeyRecorder(recording: boolean, recorder: Recorder): RefObject<Recorder> {
  const latest = useRef(recorder);
  latest.current = recorder;
  useEffect(() => {
    if (!recording) return;
    return waitForKeys({
      take: (event) => latest.current.take(event),
      stop: () => latest.current.stop(),
    });
  }, [recording]);
  return latest;
}
