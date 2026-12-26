import { Fragment } from "react";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";

export interface ConversationMenuItem {
  label: string;
  onClick: () => void;
  shortcut?: string;
  /** A second line under the label. */
  description?: string;
  /** A word at the row's end. */
  trailing?: string;
  /** Starts a group of its own, under a line. */
  group?: boolean;
}

// Where it opens: at the pointer for a right-click, or hanging from the entry's
// ⋯ button, which it follows as the conversation scrolls.
export type ConversationMenuAt = { x: number; y: number } | { anchor: HTMLElement };

// What an entry offers: copying it, taking it to the composer, and forking the
// session. It stays inside the conversation, whose edges would clip it.
export function ConversationMenu({
  at,
  bounds,
  items,
  onClose,
}: {
  at: ConversationMenuAt;
  bounds: HTMLElement | null;
  items: ConversationMenuItem[];
  onClose: () => void;
}) {
  const placement = "anchor" in at ? { anchor: at.anchor } : { x: at.x, y: at.y };
  return (
    <ContextMenuShell {...placement} bounds={bounds} onClose={onClose}>
      {items.map((item, i) => (
        <Fragment key={item.label}>
          {item.group && i > 0 && <ContextMenuSeparator />}
          <ContextMenuItem
            label={item.label}
            shortcut={item.shortcut}
            description={item.description}
            trailing={item.trailing && <span className="text-[10px]">{item.trailing}</span>}
            onClick={() => {
              item.onClick();
              onClose();
            }}
          />
        </Fragment>
      ))}
    </ContextMenuShell>
  );
}
