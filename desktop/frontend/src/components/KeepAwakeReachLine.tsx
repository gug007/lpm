import { openReachSwitch } from "../openReachSwitch";
import { SmartphoneIcon } from "./icons";

// The bottom of the Keep awake menu while the switch under Mobile devices holds
// the machine too, whatever is picked here.
export function KeepAwakeReachLine({ slug }: { slug: string | null }) {
  return (
    <div className="mx-1 mb-0.5 mt-1.5 flex items-start gap-2 rounded-md bg-[var(--bg-hover)] px-2 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
      <span className="mt-px flex shrink-0 text-[var(--text-muted)]">
        <SmartphoneIcon size={13} />
      </span>
      <span className="min-w-0 flex-1">Set under Mobile devices in Settings</span>
      <button
        type="button"
        onClick={() => openReachSwitch(slug)}
        className="shrink-0 rounded font-medium text-[var(--text-primary)] outline-none hover:underline focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60"
      >
        Change…
      </button>
    </div>
  );
}
