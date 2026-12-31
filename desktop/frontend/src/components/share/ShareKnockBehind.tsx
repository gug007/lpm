import { useShareHome } from "../../share/useShareHome";
import type { HostedShare } from "../../store/tabShares";
import { PersonAvatar } from "./PersonAvatar";

// Someone else asking, one line under the card being answered.
export function ShareKnockBehind({ name, share, joins }: { name: string; share: HostedShare; joins: boolean }) {
  const home = useShareHome(share);
  const text = joins ? `${name} is waiting to join ${share.label} in ${home}` : `${name} asks to type`;
  return (
    <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2 text-[13px] text-[var(--text-secondary)] shadow-lg">
      <PersonAvatar name={name} size={22} />
      <span title={text} className="min-w-0 flex-1 truncate">
        {text}
      </span>
    </div>
  );
}
