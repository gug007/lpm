import { FileCog, FileText, Image, Paperclip, ScrollText } from "lucide-react";
import { useState } from "react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../../composerText";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { THIS_COMPUTER } from "../../signin";
import type { SupportAttachment } from "../../support/supportChatStore";
import { Tooltip } from "../ui/Tooltip";

type Kind = SupportAttachment["kind"];

const ITEMS: { kind: Kind; icon: typeof Image; label: string; note: string }[] = [
  { kind: "screenshot", icon: Image, label: "Screenshot of lpm", note: "The window or one area of it" },
  { kind: "log", icon: ScrollText, label: "Lines from lpm's log", note: "You see and trim them first" },
  { kind: "config", icon: FileCog, label: "A project's lpm config", note: "Names and paths removed" },
  { kind: "file", icon: FileText, label: "A file…", note: `From anywhere on ${THIS_COMPUTER}` },
];

// The composer's paperclip: what a report often needs beside the words.
// `screenshots` is off where lpm can't take one itself.
export function SupportAttachMenu({
  screenshots,
  disabled,
  onPick,
}: {
  screenshots: boolean;
  disabled?: boolean;
  onPick: (kind: Kind) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useOutsideClick<HTMLDivElement>(() => setOpen(false), open);
  useDismissOnEscape(open, () => setOpen(false));
  const items = ITEMS.filter((item) => screenshots || item.kind !== "screenshot");

  return (
    <div ref={box} className="relative">
      {open && (
        <div
          role="menu"
          aria-label="Attach"
          className="absolute bottom-full left-0 z-20 mb-2 w-[284px] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
        >
          <p className="px-2 py-1.5 text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]">Attach</p>
          {items.map(({ kind, icon: Icon, label, note }) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(kind);
              }}
              className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Icon size={15} className="mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] text-[var(--text-primary)]">{label}</span>
                <span className="text-[11.5px] text-[var(--text-muted)]">{note}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <Tooltip content="Attach" delay={COMPOSER_TOOLTIP_DELAY_MS} disabled={open}>
        <button
          type="button"
          aria-label="Attach"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${
            open
              ? "bg-[var(--composer-hover-bg)] text-[var(--composer-fg)]"
              : "text-[var(--composer-fg-muted)] hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]"
          }`}
        >
          <Paperclip size={15} aria-hidden="true" />
        </button>
      </Tooltip>
    </div>
  );
}
