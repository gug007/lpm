import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

export interface ConversationMenuItem {
  label: string;
  onClick: () => void;
}

export interface ConversationMenuAt {
  x: number;
  y: number;
}

// What a right-click on an entry offers: copying it, and taking it to the composer.
export function ConversationMenu({
  at,
  items,
  onClose,
}: {
  at: ConversationMenuAt;
  items: ConversationMenuItem[];
  onClose: () => void;
}) {
  return (
    <ContextMenuShell x={at.x} y={at.y} onClose={onClose}>
      {items.map((item) => (
        <ContextMenuItem
          key={item.label}
          label={item.label}
          onClick={() => {
            item.onClick();
            onClose();
          }}
        />
      ))}
    </ContextMenuShell>
  );
}
