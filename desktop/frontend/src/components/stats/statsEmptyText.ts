import { shortUsageDate } from "../../agentUsageFormat";
import type { UsageMachine } from "../../types";
import { addDays, localDate } from "./statsDates";
import { ALL_MACHINES, LOCAL_MACHINE, countedMachines, machineNames } from "./statsMachines";

interface EmptyPeriod {
  days: number;
  machine: string;
  machines: UsageMachine[];
  /** A longer period with usage in it, null for none, undefined while unknown. */
  earlier: number | null | undefined;
  today?: string;
}

interface EmptyText {
  title: string;
  body: string;
  /** What the button to the longer period says. */
  action?: string;
}

function projectsWhere(machine: string, machines: UsageMachine[]): string {
  if (machine === LOCAL_MACHINE || machines.length < 2) return "in your local projects";
  if (machine === ALL_MACHINES) return `in your projects on ${countedMachines(machines)}`;
  return `in the projects on ${machineNames(machines)[machine] ?? "that computer"}`;
}

export function statsEmptyText({
  days,
  machine,
  machines,
  earlier,
  today = localDate(),
}: EmptyPeriod): EmptyText {
  const where = projectsWhere(machine, machines);
  if (days === 0 || earlier === null) {
    const picked = machine !== ALL_MACHINES && machine !== LOCAL_MACHINE;
    return {
      title: picked ? "No agent usage yet" : "No local agent usage yet",
      body: `lpm reads token counts from Claude Code and Codex session histories. Usage shows up here after an agent runs ${
        picked ? where : "in one of your local projects"
      }.`,
    };
  }
  const since = days === 1 ? "midnight" : shortUsageDate(addDays(today, 1 - days));
  const quiet = `Claude Code and Codex haven't run ${where} since ${since}.`;
  return {
    title: days === 1 ? "No agent usage today" : `No agent usage in the last ${days} days`,
    body: earlier === undefined ? quiet : `${quiet} Earlier days are still here.`,
    action:
      earlier === undefined
        ? undefined
        : earlier === 0
          ? "See all time"
          : `See the last ${earlier} days`,
  };
}
