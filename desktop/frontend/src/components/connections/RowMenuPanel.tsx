import { createPortal } from "react-dom";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import type { RowMenuItem } from "./RowMenu";

const MENU_WIDTH = 176;

// The panel is portaled to the body because the settings pane animates in, and
// an animated transform makes the pane the containing block for anything fixed
// inside it — the menu would be positioned against the pane and then clipped
// away by the scroll container, i.e. the button would look dead.
export function RowMenuPanel({
  anchor,
  align = "end",
  items,
  onClose,
}: {
  anchor: HTMLElement;
  align?: "start" | "end";
  items: RowMenuItem[];
  onClose: () => void;
}) {
  return createPortal(
    <ContextMenuShell anchor={anchor} align={align} minWidth={MENU_WIDTH} onClose={onClose}>
      {items.map((item) => (
        <ContextMenuItem
          key={item.label}
          label={item.label}
          disabled={item.disabled}
          destructive={item.destructive}
          onClick={() => {
            onClose();
            item.onClick();
          }}
        />
      ))}
    </ContextMenuShell>,
    document.body,
  );
}
