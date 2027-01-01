import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOverlay } from "../../store/overlay";
import { TODO_SMALL } from "./todoStyles";

interface TodoBarMenuProps {
  label: string;
  icon: ReactNode;
  width: number;
  role?: "menu" | "dialog";
  disabled?: boolean;
  panelClassName: string;
  // A pick clears the selection, which takes the bar and this with it.
  children: ReactNode;
}

// A button in the bar over the list, and what it opens under it.
export function TodoBarMenu({ label, icon, width, role = "menu", disabled, panelClassName, children }: TodoBarMenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width,
    flip: true,
  });
  useOverlay(open);
  useDismissOnEscape(open, () => {
    close();
    triggerRef.current?.focus();
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        aria-haspopup={role}
        aria-expanded={open}
        className={TODO_SMALL}
      >
        {icon}
        {label}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open &&
        style &&
        createPortal(
          <div ref={panelRef} role={role} aria-label={label} style={style} className={`z-[80] overflow-y-auto ${panelClassName}`}>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
