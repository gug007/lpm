import { useEffect, useRef } from "react";
import { Lock, X } from "lucide-react";
import {
  REPLY_BUTTONS,
  REPLY_DETAILS,
  REPLY_FOOTER_LABEL,
  REPLY_FOOTER_SHOWS,
  REPLY_FOOTER_SHOW_LABEL,
  REPLY_FOOTER_SHOW_NOTE,
  type ReplyDetail,
  type ReplyFooterItem,
} from "../../conversation/replyFooter";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Toggle } from "../ui/Toggle";
import type { ReplyFooterChoice } from "./useReplyFooter";

const HEADING = "px-3 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]";

// Which buttons and details sit under a reply, and when the row is up, opened
// from the row's ⋯ menu and standing to the row's right. The row is its
// preview: every switch lands there at once.
export function ConversationFooterPanel({
  anchor,
  bounds,
  footer,
  canRead,
  canPin,
  samples,
  onClose,
}: {
  /** The reply's footer row. */
  anchor: HTMLElement;
  bounds: HTMLElement | null;
  footer: ReplyFooterChoice;
  /** Reading aloud is on in Settings, so the reply has the button to show. */
  canRead: boolean;
  canPin: boolean;
  /** This reply's own details, said beside their switches. */
  samples: Partial<Record<ReplyDetail, string>>;
  onClose: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.querySelector<HTMLElement>('[role="switch"]')?.focus();
  }, []);

  const row = (item: ReplyFooterItem, sample?: string) => (
    <div key={item} className="flex h-8 items-center gap-2 px-3">
      <span className="text-[13px] text-[var(--text-primary)]">{REPLY_FOOTER_LABEL[item]}</span>
      {sample && <span className="min-w-0 truncate text-[12px] text-[var(--text-muted)]">{sample}</span>}
      <span className="ml-auto flex shrink-0">
        <Toggle
          enabled={footer.shown[item]}
          onChange={(on) => footer.set(item, on)}
          aria-label={REPLY_FOOTER_LABEL[item]}
        />
      </span>
    </div>
  );

  return (
    <ContextMenuShell anchor={anchor} side="right" bounds={bounds} minWidth={320} onClose={onClose}>
      <div ref={body} role="dialog" aria-label="Reply footer" className="flex w-[320px] flex-col">
        <header className="flex items-start gap-2 px-3 pb-1 pt-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">Reply footer</h2>
            <p className="text-[11.5px] text-[var(--text-muted)]">Applies to every conversation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </header>
        <h3 className={HEADING}>Buttons</h3>
        {REPLY_BUTTONS.filter((item) => (item !== "read" || canRead) && (item !== "pin" || canPin)).map((item) => row(item))}
        <div className="flex h-8 items-center gap-2 px-3">
          <span className="text-[13px] text-[var(--text-primary)]">More ⋯</span>
          <span className="ml-auto flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
            <Lock size={11} aria-hidden="true" />
            Always shown
          </span>
        </div>
        <h3 className={HEADING}>Details</h3>
        {REPLY_DETAILS.map((item) => row(item, samples[item]))}
        <h3 className={HEADING}>When to show</h3>
        <div className="flex flex-col gap-1.5 px-3">
          <SegmentedControl
            ariaLabel="When to show"
            value={footer.show}
            options={REPLY_FOOTER_SHOWS.map((show) => ({ value: show, label: REPLY_FOOTER_SHOW_LABEL[show] }))}
            onChange={footer.setShow}
            fullWidth
          />
          <p className="text-[11.5px] leading-snug text-[var(--text-muted)]">{REPLY_FOOTER_SHOW_NOTE[footer.show]}</p>
        </div>
        <footer className="mt-2 flex items-center gap-2 border-t border-[var(--border)] px-2 pb-1 pt-2">
          <button type="button" onClick={footer.reset} disabled={footer.isDefault} className={`${BTN_QUIET} disabled:opacity-40`}>
            Reset to default
          </button>
          <button type="button" onClick={onClose} className={`${BTN_PRIMARY} ml-auto`}>
            Done
          </button>
        </footer>
      </div>
    </ContextMenuShell>
  );
}
