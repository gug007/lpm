import { AgentModels } from "../bridge/commands";
import { LOCAL_MACHINE, setAgentModelCatalog } from "./agentModelCatalog";
import { peerSlugOf } from "./peer/markers";

// The CLIs change their lists rarely, and asking a paired computer costs a
// round trip, so an answer is kept this long before the next ask.
const FRESH_MS = 5 * 60_000;
const asked = new Map<string, number>();

/** The computer a project lives on, as the catalog keys it. */
export function machineOf(projectName = ""): string {
  return peerSlugOf(projectName) ?? LOCAL_MACHINE;
}

/** Asks the computer `projectName` lives on (this one for "") for its agents'
 *  models, unless it was asked less than `freshMs` ago. A computer running an
 *  lpm without the command keeps this one's lists. */
export function loadAgentModels(projectName = "", freshMs = FRESH_MS): void {
  const machine = machineOf(projectName);
  const now = Date.now();
  const last = asked.get(machine);
  if (last !== undefined && now - last < freshMs) return;
  asked.set(machine, now);
  AgentModels(machine === LOCAL_MACHINE ? undefined : projectName).then(
    (answer) => setAgentModelCatalog(machine, answer),
    () => {},
  );
}
