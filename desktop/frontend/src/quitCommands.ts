import { RunningCommands } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { tabHomeName } from "./components/ProjectNameDisplay";
import { useAppStore } from "./store/app";

/** A terminal command that has run long enough for quitting to lose something. */
export interface LongCommand {
  id: string;
  /** The project it runs in, by the name the sidebar gives it, or "Terminals". */
  place: string;
  command: string;
  /** Millis, or null when nothing says when it started. */
  since: number | null;
  /** Whether a `terminal-command` event tells when it ends. */
  told: boolean;
}

const LONG_MS = 60_000;

/** The commands in this computer's terminals that have run for a minute or more,
 *  the longest first. A paired computer's carry on there. */
export async function longCommands(): Promise<LongCommand[]> {
  const running = await RunningCommands().catch(() => []);
  const { projects } = useAppStore.getState();
  const now = Date.now();
  return running
    .filter(({ since }) => since === null || now - since >= LONG_MS)
    .map(({ id, project, command, since, told }) => ({
      id,
      place: tabHomeName(project, projects),
      command,
      since,
      told,
    }));
}

/** Runs `changed` when a command starts or ends, or a terminal closes. */
export function onCommandsChange(changed: () => void): () => void {
  const offs = [EventsOn("terminal-command", changed), EventsOn("terminals-changed", changed)];
  return () => offs.forEach((off) => off());
}
