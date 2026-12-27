import { agentStateOf, countBusy, providerMeta, statusProvider } from "./agentStatus";
import { pauseOf } from "./agentPause";
import { listPhrase } from "./cronDescribe";
import type { StatusEntry } from "./types";

/** The agents mid-task among these statuses, each named once: the ones a branch
 *  switch would change the files under. */
export function busyAgentNames(entries: readonly StatusEntry[] | undefined): string[] {
  const busy = (entries ?? []).filter((e) => countBusy([agentStateOf(e.value)]).count > 0 && !pauseOf(e));
  return [
    ...new Set(
      busy.map((e) => {
        const provider = statusProvider(e.key);
        return provider === "unknown" ? "an agent" : providerMeta(provider).short;
      }),
    ),
  ];
}

/** "Claude is working", "Claude and Codex are working". */
export function agentsWorking(names: string[]): string {
  return `${listPhrase(names)} ${names.length === 1 ? "is" : "are"} working`;
}
