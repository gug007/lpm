import { Check, CircleAlert } from "lucide-react";
import { sameLoginLine, signedInLine, type ClaudeLoginStatus } from "../claudeLoginStatus";
import { Spinner } from "./settings/Spinner";

interface ClaudeLoginStatusStripProps {
  status: ClaudeLoginStatus;
  // Starts the sign-in over, offered while the login is still another profile's.
  onRetry?: () => void;
}

export function ClaudeLoginStatusStrip({ status, onRetry }: ClaudeLoginStatusStripProps) {
  const shared = status.signedIn && !!status.sameAsName;
  const accent = shared ? "orange" : status.signedIn ? "green" : "blue";
  const line = shared ? sameLoginLine(status) : status.signedIn ? signedInLine(status) : "Waiting for the browser…";
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2 text-xs font-medium"
      style={{
        backgroundColor: `color-mix(in srgb, var(--accent-${accent}) 9%, transparent)`,
        color: `var(--accent-${accent}-text)`,
      }}
    >
      {shared ? (
        <CircleAlert size={14} strokeWidth={2.25} className="shrink-0" />
      ) : status.signedIn ? (
        <Check size={14} strokeWidth={2.25} />
      ) : (
        <Spinner size={12} />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate">{line}</p>
        {shared && (
          <p className="mt-0.5 font-normal leading-snug text-[var(--text-secondary)]">
            Your browser signs in with the claude.ai account it's already on. Switch accounts on claude.ai, or
            copy the link below into a private window, then sign in again.
          </p>
        )}
      </div>
      {shared && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          Sign in again
        </button>
      )}
    </div>
  );
}
