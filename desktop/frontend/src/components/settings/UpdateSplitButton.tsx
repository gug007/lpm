import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useUpdateImpact } from "../../hooks/useUpdateImpact";
import { nowHint, waitHint } from "../../updateImpact";

const HALF = "bg-[var(--accent-green)] text-xs font-medium text-white transition-opacity hover:opacity-90";

// Update now, or once nothing the restart would stop is running — the choice
// `lpm update` makes.
export function UpdateSplitButton({ onNow, onWait }: { onNow: () => void; onWait: () => void }) {
  const [open, setOpen] = useState(false);
  const impact = useUpdateImpact(open);
  const close = () => setOpen(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width: 248,
  });
  const items = [
    { label: "Update now", hint: impact ? nowHint(impact) : "", run: onNow },
    { label: "When done", hint: impact ? waitHint(impact) : "", run: onWait },
  ];

  return (
    <>
      <div className="inline-flex">
        <button type="button" onClick={onNow} className={`rounded-l-md px-3 py-1.5 ${HALF}`}>
          Update
        </button>
        <button
          ref={triggerRef}
          type="button"
          aria-label="When to update"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`rounded-r-md border-l border-black/15 px-1.5 ${HALF}`}
        >
          <ChevronDown size={13} />
        </button>
      </div>
      {open &&
        style &&
        createPortal(
          <div
            ref={panelRef}
            style={style}
            role="menu"
            aria-label="When to update"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                close();
              }
            }}
            className="z-[70] rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] p-1 shadow-2xl"
          >
            {items.map((item, i) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                autoFocus={i === 0}
                onClick={() => {
                  close();
                  item.run();
                }}
                className="block w-full rounded-md px-2.5 py-1.5 text-left outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]"
              >
                <span className="block text-[13px] text-[var(--text-primary)]">{item.label}</span>
                <span className="block text-[11px] text-[var(--text-muted)]">{item.hint}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
