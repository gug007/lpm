import { useEffect } from "react";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { useTabShares, watchTabShares } from "../../store/tabShares";
import { SharedByYouRow } from "./SharedByYouRow";

// Every tab this machine is sharing, whichever project is open, so none stays
// shared unseen. There only while something is shared.
export function SidebarSharedByYou() {
  const hosted = useTabShares((s) => s.hosted);
  useEffect(() => watchTabShares(), []);

  if (hosted.length === 0 || IS_MIRROR_WINDOW) return null;
  return (
    <div className="mx-2 mb-2 border-t border-[var(--border)] pt-2">
      <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        Shared by you
      </div>
      <div className="max-h-[30vh] overflow-y-auto">
        {hosted.map((share) => (
          <SharedByYouRow key={`${share.machine ?? ""}:${share.id}`} share={share} />
        ))}
      </div>
    </div>
  );
}
