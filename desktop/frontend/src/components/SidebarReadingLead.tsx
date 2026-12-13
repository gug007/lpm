import { ReadingTabIcon } from "./ReadingTabIcon";
import { ReadingToggle } from "./ReadingToggle";

const LEAD_BUTTON_CLASS =
  "pointer-events-auto -mx-[3px] flex h-5 w-5 items-center justify-center rounded-md text-[var(--text-muted)] outline-none hover:bg-[var(--bg-active)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 aria-disabled:cursor-default aria-disabled:hover:bg-transparent";

/** The reading's bars in the empty slot before an agent's name, as its tab
 *  shows them. They sit over the row rather than in it, so a click on them
 *  pauses or plays instead of opening the tab. `lead` is the row's own left
 *  padding, which lines them up with the slot. */
export function SidebarReadingLead({ terminalId, lead }: { terminalId: string; lead: string }) {
  return (
    <span className={`pointer-events-none absolute inset-y-0 left-0 flex items-center ${lead}`}>
      <ReadingToggle className={LEAD_BUTTON_CLASS}>
        <ReadingTabIcon terminalId={terminalId} />
      </ReadingToggle>
    </span>
  );
}
