import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { copyToClipboard } from "../copyToClipboard";
import { toast } from "../notifications/toast";
import type { ClaudeAccount } from "../types";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuShell } from "./ui/ContextMenuShell";

interface AccountRowMenuProps {
  account: ClaudeAccount;
  // Unset for a signed-out account, whose row has the button for it.
  onSignInAgain?: () => void;
  // Unset for a main login that can't be named.
  onRename?: () => void;
  // Unset for the main login, which can't be removed.
  onRemove?: () => void;
}

async function copyId(id: string) {
  if (await copyToClipboard(id)) toast.success("Account id copied");
}

/** The ⋯ menu on an account; none where nothing can be done with it. */
export function AccountRowMenu({ account, onSignInAgain, onRename, onRemove }: AccountRowMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  const pick = (fn: () => void) => () => {
    close();
    fn();
  };

  return (
    <>
      <button
        type="button"
        aria-label={`More for ${account.label}`}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        // The menu closes itself on an outside mousedown; let this click do it instead.
        onMouseDown={(e) => {
          if (anchor) e.stopPropagation();
        }}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
      >
        <Ellipsis size={14} />
      </button>
      {anchor && (
        <ContextMenuShell anchor={anchor} align="end" onClose={close}>
          {onSignInAgain && <ContextMenuItem label="Sign in again" onClick={pick(onSignInAgain)} />}
          {onRename && <ContextMenuItem label="Rename" onClick={pick(onRename)} />}
          {onRemove && (
            <>
              <ContextMenuItem label="Copy account id" onClick={pick(() => void copyId(account.id))} />
              <ContextMenuSeparator />
              <ContextMenuItem label="Remove…" destructive onClick={pick(onRemove)} />
            </>
          )}
        </ContextMenuShell>
      )}
    </>
  );
}
