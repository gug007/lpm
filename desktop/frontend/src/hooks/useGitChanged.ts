import { useEffect, useRef } from "react";
import { EventsOn } from "../../bridge/runtime";
import { GIT_CHANGED_EVENT } from "../types";

type GitChangedPayload = { path: string; files?: string[] | null };

const EVENTS = [GIT_CHANGED_EVENT];

// Run `onChanged` whenever the project's git state changes. The watcher emits the
// project path plus the repo-relative files that moved (null = "unknown", refetch
// everything); consumers that only track a subset filter on `changedFiles`.
// While `active` is false (a hidden tab) events are held back, and the next
// showing replays them as one unknown change. `events` adds others that carry the
// project's path; pass a constant list.
export function useGitChanged(
  projectPath: string,
  onChanged: (changedFiles: string[] | null) => void,
  active = true,
  events = EVENTS,
) {
  const activeRef = useRef(active);
  activeRef.current = active;
  const missedRef = useRef(false);

  useEffect(() => {
    const deliver = (files: string[] | null) => {
      if (!activeRef.current) {
        missedRef.current = true;
        return;
      }
      onChanged(files);
    };
    const onEvent = (payload: GitChangedPayload | string) => {
      // Tolerate the legacy bare-string payload: treat it as "unknown".
      if (typeof payload === "string") {
        if (payload === projectPath) deliver(null);
        return;
      }
      if (payload?.path === projectPath) deliver(payload.files ?? null);
    };
    const cancels = events.map((event) => EventsOn(event, onEvent));
    return () => {
      for (const cancel of cancels) if (typeof cancel === "function") cancel();
    };
  }, [projectPath, onChanged, events]);

  useEffect(() => {
    if (!active || !missedRef.current) return;
    missedRef.current = false;
    onChanged(null);
  }, [active, onChanged]);
}
