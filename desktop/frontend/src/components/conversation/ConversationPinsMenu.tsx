import { X } from "lucide-react";
import type { PlacedPin } from "../../conversation/chatPins";
import { forkWhen } from "../../conversation/rowLabels";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

// Every pin in the chat, in its order, under their count on the prompt line: one
// to go to, or to unpin.
export function ConversationPinsMenu({
  anchor,
  bounds,
  placed,
  onGo,
  onUnpin,
  onClose,
}: {
  anchor: HTMLElement;
  bounds: HTMLElement | null;
  placed: PlacedPin[];
  onGo: (id: string) => void;
  onUnpin: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <ContextMenuShell anchor={anchor} align="end" bounds={bounds} onClose={onClose}>
      <div className="max-h-[min(360px,50vh)] w-[min(340px,70vw)] overflow-y-auto">
        {placed.map(({ pin }) => (
          <ContextMenuItem
            key={pin.id}
            label={pin.label}
            trailing={pin.at !== undefined && <span className="text-[10px]">{forkWhen(pin.at)}</span>}
            trailingAction={{ label: "Unpin", icon: <X size={12} aria-hidden="true" />, onClick: () => onUnpin(pin.id) }}
            onClick={() => onGo(pin.id)}
          />
        ))}
      </div>
    </ContextMenuShell>
  );
}
