import { shellsLabel, type AgentPause } from "../agentPause";
import { AGENT_CHIP } from "./agentChip";
import { PauseIcon } from "./icons";

/** "1 shell" — what a paused agent waits on, where a mark and a clock would
 *  otherwise say how its turn is going. */
export function AgentShellChip({
  pause,
  glyph = true,
  className = "",
}: {
  pause: AgentPause;
  glyph?: boolean;
  className?: string;
}) {
  return (
    <span
      data-agent-shells={pause.shells.length}
      className={`${AGENT_CHIP} bg-[color-mix(in_srgb,var(--accent-violet)_18%,transparent)] text-[var(--accent-violet-text)] ${className}`}
    >
      {glyph && <PauseIcon />}
      {shellsLabel(pause)}
    </span>
  );
}
