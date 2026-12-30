import { useCallback, useEffect, useState } from "react";
import { ReadMemorySessions } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { errorText } from "../../errorText";
import { memoryOwner } from "../../memoryOwner";
import { MEMORY_CHANGED_EVENT, type MemorySession } from "../../types";

/** The sessions the project shares with its copies, read again whenever an
 *  agent saves one while they're on screen. */
export function useMemoryFolder(projectName: string, visible: boolean) {
  const [sessions, setSessions] = useState<MemorySession[]>([]);
  const [dir, setDir] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const state = await ReadMemorySessions(projectName);
      setSessions(state.sessions);
      setDir(state.dir);
      setError("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoaded(true);
    }
  }, [projectName]);

  // Whoever owns the folder the backend answered with: the project itself, or
  // the original this project is a copy of. Saves are announced under the
  // owner's name, so the watcher needs no knowledge of copies.
  const owner = memoryOwner(projectName, dir);

  useEffect(() => {
    if (visible) void refresh();
  }, [visible, refresh]);

  useEffect(() => {
    if (!visible) return;
    const off = EventsOn(MEMORY_CHANGED_EVENT, (changed: string) => {
      if (changed === projectName || changed === owner) void refresh();
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, [visible, projectName, owner, refresh]);

  return { sessions, owner, loaded, error, refresh };
}
