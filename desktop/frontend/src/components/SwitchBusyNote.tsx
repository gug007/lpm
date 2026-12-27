import { TriangleAlert } from "lucide-react";
import { agentsWorking } from "../busyAgents";

/** Above a list of branches while an agent works on the files they'd change. */
export function SwitchBusyNote({ agents }: { agents: string[] }) {
  if (agents.length === 0) return null;
  const who = agentsWorking(agents);
  return (
    <div className="mx-2.5 mt-2 flex items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] px-2.5 py-1.5 text-[12px] leading-[17px] text-[var(--text-secondary)]">
      <TriangleAlert size={13} className="shrink-0 text-[var(--accent-amber)]" />
      <span>
        {who[0].toUpperCase() + who.slice(1)} here. Switching changes {agents.length === 1 ? "its" : "their"} files.
      </span>
    </div>
  );
}
