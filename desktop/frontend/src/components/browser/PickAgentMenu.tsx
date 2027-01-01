import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { MenuCheck } from "../ui/MenuCheck";
import type { PickDestination } from "./pickTarget";
import { TargetMark } from "./TargetMark";

interface PickAgentMenuProps {
  anchor: HTMLElement;
  choices: PickDestination[];
  target: PickDestination | null;
  onChoose: (id: string) => void;
  onClose: () => void;
  /** What the list is for. */
  label?: string;
}

/** The open agents a pick can go to, for the one that's running, or with none
 *  open those it can start. */
export function PickAgentMenu({ anchor, choices, target, onChoose, onClose, label = "Send this pick to" }: PickAgentMenuProps) {
  return (
    <ContextMenuShell anchor={anchor} align="end" onClose={onClose}>
      <div role="menu" aria-label={label} className="max-h-[min(20rem,50vh)] max-w-72 overflow-y-auto">
        {choices.map((choice) => (
          <ContextMenuItem
            key={choice.id}
            icon={<TargetMark target={choice} />}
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
