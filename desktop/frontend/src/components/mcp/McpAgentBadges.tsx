import { Globe } from "lucide-react";
import { AGENT_LABEL, type McpAgentState } from "../../mcpServers";

// The agents a server works in. One switched off is struck through; one whose
// switch covers every project carries a globe.
export function McpAgentBadges({ agents }: { agents: McpAgentState[] }) {
  return (
    <>
      {agents.map((a) => {
        const where = a.everywhere ? "in every project" : "in this project";
        return (
          <span
            key={a.agent}
            title={`${AGENT_LABEL[a.agent]}: ${a.on ? "on" : "off"} ${where}`}
            className={`inline-flex items-center gap-1 rounded bg-[var(--bg-secondary)] px-1.5 py-px text-[10.5px] ${
              a.on ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)] line-through"
            }`}
          >
            {a.everywhere && <Globe size={9} aria-hidden />}
            {AGENT_LABEL[a.agent]}
            <span className="sr-only">{a.on ? ", on" : ", off"}</span>
          </span>
        );
      })}
    </>
  );
}
