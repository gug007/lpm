import { Coffee } from "lucide-react";
import { useKeepAwakeSession } from "../../hooks/useKeepAwakeSession";
import type { HostedShare } from "../../store/tabShares";

/** While somebody is in the tab, that the computer it runs on stays awake for
 *  them: this one (`slug` null), or a paired one. */
export function ShareAwakeNote({ share, slug, name }: { share: HostedShare; slug: string | null; name: string }) {
  const { state } = useKeepAwakeSession(slug);
  const held = state?.sharing && state.power === "awake" && share.guests.some((g) => g.connected);
  if (!held) return null;
  return (
    <div className="mt-2 flex items-center gap-2 text-xs text-[var(--text-muted)]">
      <Coffee size={13} aria-hidden className="shrink-0 text-[var(--accent-amber-text)]" />
      {name} stays awake while they’re here.
    </div>
  );
}
