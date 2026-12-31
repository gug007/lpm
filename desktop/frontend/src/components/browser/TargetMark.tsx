import { isAICLI } from "../../types";
import { TerminalIcon } from "../icons";
import { LaunchpadMark } from "../LaunchpadMark";

/** What leads the row of a tab something can go to: its emoji or its agent's
 *  mark, and a terminal's icon for a plain one. */
export function TargetMark({ target }: { target: { agent?: string; emoji?: string } }) {
  if (isAICLI(target.agent)) return <LaunchpadMark agent={target.agent} emoji={target.emoji || undefined} size={12} />;
  return (
    <span className="flex [&>svg]:h-3 [&>svg]:w-3">
      <TerminalIcon />
    </span>
  );
}
