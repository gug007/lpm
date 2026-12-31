import { X } from "lucide-react";
import { useRef, useState } from "react";
import { remindTomorrow, skipVersion } from "../store/updatePutOff";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

// The × of the sidebar's update offer: away until tomorrow, or for good until a
// newer version is out.
export function UpdatePutOffButton({ version, className }: { version: string; className: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Hide this update"
        title="Hide this update"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${className} ${open ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : ""}`}
      >
        <X size={12} />
      </button>
      {open && ref.current && (
        <ContextMenuShell anchor={ref.current} side="top" minWidth={196} onClose={() => setOpen(false)}>
          <ContextMenuItem label="Remind me tomorrow" description="Hides this until then" onClick={close(remindTomorrow)} />
          {version && (
            <ContextMenuItem
              label={`Skip ${version}`}
              description="Shows again for the next version"
              onClick={close(() => skipVersion(version))}
            />
          )}
        </ContextMenuShell>
      )}
    </>
  );
}
