import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useOverlay } from "../../store/overlay";

interface TalkMenuProps {
  // What the menu changes, for a screen reader.
  ariaLabel: string;
  listLabel?: string;
  multiple?: boolean;
  width?: number;
  // The trigger's look: a row's title or its value (talkStyles).
  className: string;
  trigger: ReactNode;
  // The choices (TalkMenuOption), given a way to close the menu.
  children: (close: () => void) => ReactNode;
}

// A part of a plan row that is also its menu, opening over the card.
export function TalkMenu({ ariaLabel, listLabel = ariaLabel, multiple, width = 240, className, trigger, children }: TalkMenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useOverlay(open);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width,
    side: "above",
    flip: true,
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((on) => !on)}
        className={className}
      >
        {trigger}
        <ChevronDown size={12} aria-hidden className="shrink-0 opacity-70" />
      </button>
      {open &&
        style &&
        createPortal(
          <div
            ref={panelRef}
            style={style}
            role="listbox"
            aria-multiselectable={multiple}
            aria-label={listLabel}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              close();
              triggerRef.current?.focus();
            }}
            className="z-[70] max-h-72 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] p-1 shadow-2xl"
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}
