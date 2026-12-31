import { ArrowRight, ExternalLink } from "lucide-react";
import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import { UPDATES_INSTALL_IN_APP } from "../releasePage";
import { loadReleaseNotes } from "../store/releaseNotes";
import { updateVerdict, verdictAction, type UpdateImpact } from "../updateImpact";
import { SidebarRowPopover } from "./SidebarRowPopover";
import { UpdatePutOffButton } from "./UpdatePutOffButton";
import { UpdateTimelineCard } from "./UpdateTimelineCard";
import { UpdateVerdictLine } from "./UpdateVerdictLine";

export const UPDATE_NOTES_HOVER_MS = 250;
const TIMELINE_WIDTH = 320;

interface SidebarUpdateOfferProps {
  currentVersion: string;
  latestVersion: string;
  className: string;
  padding: string;
  /** The × that puts the offer off. */
  buttonClass: string;
  /** What updating now would do, once known. */
  impact?: UpdateImpact | null;
  onUpdate: () => void;
}

// The running version sits beside the new one so the row can't be read as the
// version you have; resting on it lists what every release in between brought.
// Under it, whether updating now is safe, and the button says what pressing does.
export function SidebarUpdateOffer({
  currentVersion,
  latestVersion,
  className,
  padding,
  buttonClass,
  impact,
  onUpdate,
}: SidebarUpdateOfferProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const timer = useRef<number | null>(null);
  const popoverId = useId();
  const target = latestVersion || "update";
  const explains = Boolean(currentVersion && latestVersion);

  useEffect(() => {
    if (explains) loadReleaseNotes(currentVersion, latestVersion);
  }, [explains, currentVersion, latestVersion]);

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  useEffect(() => clearTimer, []);

  const show = (row: HTMLElement, delay: number) => {
    if (!explains) return;
    clearTimer();
    loadReleaseNotes(currentVersion, latestVersion);
    const rect = row.getBoundingClientRect();
    timer.current = window.setTimeout(() => setAnchor(rect), delay);
  };
  const hide = () => {
    clearTimer();
    setAnchor(null);
  };
  const showOnKeyboardFocus = (e: FocusEvent<HTMLButtonElement>) => {
    if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget, 0);
  };

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => {
          hide();
          onUpdate();
        }}
        onMouseEnter={(e) => show(e.currentTarget, UPDATE_NOTES_HOVER_MS)}
        onMouseLeave={hide}
        onFocus={showOnKeyboardFocus}
        onBlur={hide}
        aria-label={`${UPDATES_INSTALL_IN_APP ? "Update to" : "Download"} ${target}`}
        aria-describedby={anchor ? popoverId : undefined}
        className={`flex w-full flex-col gap-1 rounded-[inherit] text-left ${padding}`}
      >
        <span className="flex w-full items-center gap-2 pr-5">
          {currentVersion && (
            <>
              <span className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]">{currentVersion}</span>
              <ArrowRight size={11} className="shrink-0 text-[var(--text-muted)]" />
            </>
          )}
          <span className="min-w-0 truncate text-xs font-medium tabular-nums text-[var(--text-primary)]">
            {latestVersion}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--accent-green-text)]">
            {UPDATES_INSTALL_IN_APP ? (impact ? verdictAction(updateVerdict(impact)) : "Update") : "Download"}
            {!UPDATES_INSTALL_IN_APP && <ExternalLink size={10} />}
          </span>
        </span>
        {impact && <UpdateVerdictLine impact={impact} />}
      </button>
      <span className="absolute right-2 top-[7px]">
        <UpdatePutOffButton version={latestVersion} className={buttonClass} />
      </span>
      {anchor && (
        <SidebarRowPopover anchor={anchor} width={TIMELINE_WIDTH} id={popoverId}>
          <UpdateTimelineCard since={currentVersion} until={latestVersion} />
        </SidebarRowPopover>
      )}
    </div>
  );
}
