import { useState } from "react";
import { Users } from "lucide-react";
import { toast } from "../../notifications/toast";
import { tabActs } from "../../palette/acts";
import { stopShare } from "../../share/shareCalls";
import { shareProject } from "../../share/shareHome";
import { useShareHome } from "../../share/useShareHome";
import { shareTint, watchingCount, type HostedShare } from "../../store/tabShares";

// One tab this machine is sharing: a click opens it, Stop ends the sharing.
export function SharedByYouRow({ share }: { share: HostedShare }) {
  const [stopping, setStopping] = useState(false);
  const home = useShareHome(share);
  const watching = watchingCount(share);
  const waiting = share.waiting.length;
  const name = `${share.label} in ${home}`;

  const stop = async () => {
    setStopping(true);
    try {
      await stopShare(share);
    } catch (err) {
      toast.error(`Couldn't stop sharing ${name}`, { description: String(err) });
    } finally {
      setStopping(false);
    }
  };

  return (
    <div className="group flex items-center rounded-md transition-colors hover:bg-[var(--bg-hover)]">
      <button
        type="button"
        title={name}
        onClick={() => tabActs.reveal(shareProject(share), share.terminalId)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left"
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${watching > 0 ? "bg-[var(--accent-green)]" : "bg-[var(--text-muted)]"}`}
        />
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-primary)]">
          {share.label} <span className="text-xs text-[var(--text-muted)]">{home}</span>
        </span>
        {waiting > 0 && (
          <span className="shrink-0 text-[11px] font-medium text-[var(--accent-amber-text)]">{waiting} waiting</span>
        )}
        {watching > 0 ? (
          <span
            aria-label={`${watching} watching`}
            className={`flex shrink-0 items-center gap-1 text-[11px] tabular-nums ${shareTint(share)}`}
          >
            <Users size={12} />
            {watching}
          </span>
        ) : (
          waiting === 0 && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">No one yet</span>
        )}
      </button>
      <button
        type="button"
        onClick={() => void stop()}
        disabled={stopping}
        aria-label={`Stop sharing ${name}`}
        className="hidden shrink-0 rounded-md py-1.5 pl-1 pr-2 text-[11px] font-medium text-[var(--accent-red-text)] hover:underline disabled:opacity-50 group-focus-within:block group-hover:block"
      >
        Stop
      </button>
    </div>
  );
}
