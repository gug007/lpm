import type { TerminalTargetInfo } from "../../store/terminalTargets";
import { isAICLI } from "../../types";
import { TerminalIcon } from "../icons";
import { LaunchpadMark } from "../LaunchpadMark";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { MenuCheck } from "../ui/MenuCheck";

interface PickAgentMenuProps {
  anchor: HTMLElement;
  choices: TerminalTargetInfo[];
  target: TerminalTargetInfo | null;
  onChoose: (terminalId: string) => void;
  onClose: () => void;
}

/** The open agents a pick can go to, for the one that's running. */
export function PickAgentMenu({ anchor, choices, target, onChoose, onClose }: PickAgentMenuProps) {
  return (
    <ContextMenuShell anchor={anchor} align="end" onClose={onClose}>
      <div role="menu" aria-label="Send this pick to" className="max-h-[min(20rem,50vh)] max-w-72 overflow-y-auto">
        {choices.map((choice) => (
          <ContextMenuItem
            key={choice.id}
            icon={
              isAICLI(choice.agent) ? (
                <LaunchpadMark agent={choice.agent} emoji={choice.emoji || undefined} size={12} />
              ) : (
                <span className="flex [&>svg]:h-3 [&>svg]:w-3">
                  <TerminalIcon />
                </span>
              )
            }
            label={choice.label}
            checked={choice.id === target?.id}
            trailing={<MenuCheck on={choice.id === target?.id} />}
            onClick={() => onChoose(choice.id)}
          />
        ))}
      </div>
    </ContextMenuShell>
  );
}
