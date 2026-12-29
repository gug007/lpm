import { agentName } from "../../../agentHandoff";
import { MACHINE } from "../../../machineWords";
import type { JobComputer } from "./useJobComputer";

// Under the prompt: the agent it would run with isn't on the computer it runs on.
export function MissingAgentNote({ agent, computer }: { agent: string; computer: JobComputer }) {
  return (
    <p role="status" className="px-1 text-[12px] leading-snug text-[var(--accent-amber-text)]">
      {agentName(agent)} isn't installed on {computer.slug ? computer.name : MACHINE.thisMachine}, so its runs can't
      start.
    </p>
  );
}
