import { useState } from "react";
import { createPortal } from "react-dom";
import { Vault } from "lucide-react";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import type { VaultLogin } from "../../sites";
import { PasswordInput } from "./PasswordInput";
import { VaultItemField } from "./VaultItemField";
import { VaultLoginPicker } from "./VaultLoginPicker";

const PANEL_WIDTH = 300;

// A login's password: typed here, with a button to check it, or read from an
// item in 1Password.
export function PasswordField({
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus = false,
  vault,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled: boolean;
  autoFocus?: boolean;
  vault: {
    project: string;
    site: string;
    /** 1Password's tool is there to pick with. */
    available: boolean;
    /** The picked item's name; empty for a typed password. */
    item: string;
    onPick: (login: VaultLogin) => void;
    onClear: () => void;
  };
}) {
  const [picking, setPicking] = useState(false);
  const [cleared, setCleared] = useState(false);
  const close = () => setPicking(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open: picking,
    onClose: close,
    width: PANEL_WIDTH,
    flip: true,
  });
  useDismissOnEscape(picking, close);
  const toggle = () => setPicking(!picking);

  return (
    <div className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
      <div ref={triggerRef}>
        {vault.item ? (
          <div className="flex flex-col gap-1">
            Password
            <VaultItemField
              title={vault.item}
              disabled={disabled}
              open={picking}
              onOpen={vault.available ? toggle : undefined}
              onClear={() => {
                close();
                setCleared(true);
                vault.onClear();
              }}
            />
          </div>
        ) : (
          <label className="flex flex-col gap-1">
            Password
            <PasswordInput
              value={value}
              onChange={onChange}
              placeholder={placeholder}
              disabled={disabled}
              autoFocus={autoFocus || cleared}
              onFocus={close}
              extra={
                vault.available && (
                  <button
                    type="button"
                    aria-label="Use a login from 1Password"
                    title="Use a login from 1Password"
                    aria-haspopup="dialog"
                    aria-expanded={picking}
                    disabled={disabled}
                    onClick={toggle}
                    className={`absolute inset-y-0 right-8 my-auto flex h-[22px] w-6 items-center justify-center rounded-[5px] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] disabled:opacity-40 ${
                      picking ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    <Vault size={13} />
                  </button>
                )
              }
            />
          </label>
        )}
      </div>
      {picking &&
        style &&
        createPortal(
          // Above the dialog the field sits in.
          <div
            ref={panelRef}
            style={style}
            role="dialog"
            aria-label="Logins in 1Password"
            data-context-menu=""
            className="z-[130] flex flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
          >
            <VaultLoginPicker
              project={vault.project}
              site={vault.site}
              onPick={(login) => {
                close();
                vault.onPick(login);
              }}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
