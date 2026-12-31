import { useState } from "react";
import { Lock } from "lucide-react";
import { KeepAwakeLock, PeerInvoke } from "../../bridge/commands";

// Under Keep the screen on too: a screen that stays on doesn't lock itself, and
// locking it now leaves the agents working.
export function KeepAwakeLockLine({ slug, canLock }: { slug: string | null; canLock: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const lock = () => {
    setError(null);
    (slug ? PeerInvoke(slug, "keep_awake_lock", {}) : KeepAwakeLock()).catch((err: unknown) => setError(String(err)));
  };
  return (
    <div className="mx-1 pb-[3px] pl-[30px] pr-2 text-[11px]">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[var(--text-muted)]">It won’t lock by itself meanwhile</span>
        {canLock && (
          <button
            type="button"
            onClick={lock}
            className="-mr-1 flex shrink-0 items-center gap-[5px] rounded px-1 font-medium text-[var(--text-primary)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60"
          >
            <Lock size={11} strokeWidth={2} aria-hidden />
            Lock now
          </button>
        )}
      </div>
      {error && <p className="mt-0.5 leading-snug text-[var(--accent-red-text)]">{error}</p>}
    </div>
  );
}
