import { Paperclip } from "lucide-react";
import { useRef, useState } from "react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../../composerText";
import { ATTACH_KINDS, MENU_KINDS, type AttachKind } from "../../support/attachKinds";
import { COMPOSER_TOOL_BUTTON_CLASS } from "../composerToolStyles";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { Tooltip } from "../ui/Tooltip";

// The composer's paperclip: what a report often needs beside the words.
// `recording` is off where lpm can't record itself.
export function SupportAttachMenu({
  recording,
  disabled,
  onPick,
}: {
  recording: boolean;
  disabled?: boolean;
  onPick: (kind: AttachKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const kinds = MENU_KINDS.filter((kind) => recording || kind !== "recording");
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Tooltip content="Attach" delay={COMPOSER_TOOLTIP_DELAY_MS} disabled={open}>
        <button
          ref={button}
          type="button"
          aria-label="Attach"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={`${COMPOSER_TOOL_BUTTON_CLASS} disabled:opacity-40 ${open ? "bg-[var(--composer-hover-bg)] text-[var(--composer-fg)]" : ""}`}
        >
          <Paperclip size={15} aria-hidden="true" />
        </button>
      </Tooltip>
      {open && button.current && (
        <ContextMenuShell anchor={button.current} side="top" minWidth={260} onClose={() => setOpen(false)}>
          {kinds.map((kind) => {
            const { icon: Icon, label, note } = ATTACH_KINDS[kind];
            return (
              <ContextMenuItem
                key={kind}
                icon={<Icon size={13} aria-hidden="true" />}
                label={label}
                description={note}
                onClick={() => {
                  setOpen(false);
                  onPick(kind);
                }}
              />
            );
          })}
        </ContextMenuShell>
      )}
    </>
  );
}
