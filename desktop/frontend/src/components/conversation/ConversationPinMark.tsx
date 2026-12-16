import { Pin } from "lucide-react";
import type { MessagePin } from "./useMessagePin";

// A pinned message's pin in the margin to its left, level with its first line,
// and the tint over it for a moment when a pin leads to it.
export function ConversationPinMark({ pin, className = "-left-6 top-[7px]" }: { pin: MessagePin; className?: string }) {
  return (
    <>
      {pin.arrived > 0 && (
        <span
          key={pin.arrived}
          aria-hidden="true"
          className="pin-arrived pointer-events-none absolute -inset-x-2.5 -inset-y-1.5 rounded-xl"
        />
      )}
      {pin.pinned && (
        <span data-find-skip className={`absolute bg-[var(--terminal-bg)] text-[var(--accent-blue)] ${className}`}>
          <Pin size={12} aria-hidden="true" className="fill-current" />
          <span className="sr-only">Pinned</span>
        </span>
      )}
    </>
  );
}
