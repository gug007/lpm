import { Check } from "lucide-react";
import { AGENT_LABEL, MCP_AGENTS, type McpAgent } from "../../mcpServers";
import { agentBlock, type McpDraft } from "./mcpDraft";

interface McpAgentChipsProps {
  draft: McpDraft;
  invalid: boolean;
  onChange: (agents: McpAgent[]) => void;
}

// Which agents get the server. One that can't run what the form holds says
// why, and can only be taken off.
export function McpAgentChips({ draft, invalid, onChange }: McpAgentChipsProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span id="mcp-agents-label" className="text-[11.5px] font-medium text-[var(--text-muted)]">
        Works in
      </span>
      <div role="group" aria-labelledby="mcp-agents-label" className="flex flex-wrap gap-1.5">
        {MCP_AGENTS.map((agent) => {
          const picked = draft.agents.includes(agent);
          const block = agentBlock(agent, draft);
          return (
            <button
              key={agent}
              type="button"
              aria-pressed={picked}
              disabled={!!block && !picked}
              title={block ?? undefined}
              onClick={() => onChange(picked ? draft.agents.filter((a) => a !== agent) : [...draft.agents, agent])}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                picked
                  ? block || invalid
                    ? "border-[var(--accent-amber)] bg-[var(--accent-amber)]/10 text-[var(--text-primary)]"
                    : "border-[var(--accent-cyan)]/50 bg-[var(--accent-cyan)]/10 text-[var(--text-primary)]"
                  : "border-dashed border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {picked && <Check size={12} className="text-[var(--accent-green)]" />}
              {AGENT_LABEL[agent]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
