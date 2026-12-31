import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { BTN_QUIET } from "./ui/buttons";

// Deny, for this time, with a menu to turn the site down for good.
export function SignInDeny({
  site,
  canNever,
  disabled,
  onDeny,
  onNever,
}: {
  site: string;
  canNever: boolean;
  disabled: boolean;
  onDeny: () => void;
  onNever: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const deny = (
    <button type="button" disabled={disabled} onClick={onDeny} className={BTN_QUIET}>
      Deny
    </button>
  );
  if (!canNever) return deny;
  return (
    <span className="flex items-center">
      {deny}
      <button
        type="button"
        aria-label="More ways to deny"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        disabled={disabled}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`${BTN_QUIET} -ml-1.5 flex h-7 items-center px-1! ${anchor ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : ""}`}
      >
        <ChevronDown size={13} />
      </button>
      {anchor && (
        <ContextMenuShell anchor={anchor} align="end" side="top" minWidth={226} onClose={() => setAnchor(null)}>
          <ContextMenuItem
            label="Deny this time"
            onClick={() => {
              setAnchor(null);
              onDeny();
            }}
          />
          <ContextMenuItem
            label={`Never for ${site}`}
            description="Lift it any time in Browser & sign-ins"
            onClick={() => {
              setAnchor(null);
              onNever();
            }}
          />
        </ContextMenuShell>
      )}
    </span>
  );
}
