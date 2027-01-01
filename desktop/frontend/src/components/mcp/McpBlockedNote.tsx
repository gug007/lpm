import type { McpProblem } from "../../mcpServers";
import { BTN_ON_NOTE } from "../ui/buttons";
import { MCP_NOTE } from "./mcpNote";
import { blockedText } from "./mcpText";

interface McpBlockedNoteProps {
  problem: McpProblem;
  // Whether it runs a command, which is what's worth checking first.
  runsCommand: boolean;
  // What this computer calls the connected one the project is on, null for one here.
  host: string | null;
  onAllow: () => void;
}

/** Why no agent uses the server, and the way out of it: Allow for Claude Code; a
 *  folder is only trusted in Codex itself, and a missing program is for the owner
 *  to install. */
export function McpBlockedNote({ problem, runsCommand, host, onAllow }: McpBlockedNoteProps) {
  return (
    <div className={`${MCP_NOTE} flex items-center gap-3 py-2`}>
      <p className="min-w-0 flex-1">{blockedText(problem, runsCommand, host)}</p>
      {problem.kind === "approval" && (
        <button type="button" onClick={onAllow} className={`shrink-0 ${BTN_ON_NOTE}`}>
          Allow
        </button>
      )}
    </div>
  );
}
