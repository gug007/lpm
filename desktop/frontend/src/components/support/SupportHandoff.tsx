import { TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { forgeWords } from "../../gitForge";
import { THIS_COMPUTER } from "../../signin";
import type { StuckFix } from "../../support/useSupportHandoff";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { SupportSignIn } from "./SupportSignIn";

// Above the composer once the chat has a fix that GitHub can't take from this
// computer: both ways on, signing in right here or sending the fix with an
// issue, so the work never ends at a dead end.
export function SupportHandoff({
  fix,
  title,
  cwd,
  onSendIssue,
  onCheck,
  onDismiss,
}: {
  fix: StuckFix;
  title: string;
  cwd: string;
  onSendIssue: () => void;
  onCheck: () => void;
  onDismiss: () => void;
}) {
  const [signingIn, setSigningIn] = useState(false);
  const noCli = fix.github === "noCli";
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]">
            Pull request to lpm
          </span>
          <span className="break-words text-[13.5px] font-medium text-[var(--text-primary)]">{title}</span>
        </div>
        <button
          type="button"
          aria-label="Not now"
          onClick={onDismiss}
          className="-mr-1 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-start gap-2 rounded-lg bg-[var(--accent-yellow)]/10 px-3 py-2 text-xs text-[var(--accent-yellow-text)]">
        <TriangleAlert size={13} className="mt-px shrink-0" aria-hidden="true" />
        <span>
          {noCli
            ? `GitHub's CLI isn't installed on ${THIS_COMPUTER}, so the pull request can't be opened from here yet.`
            : `GitHub isn't signed in on ${THIS_COMPUTER}, so the pull request can't be opened from here yet.`}
        </span>
      </div>
      {signingIn && (
        <SupportSignIn
          cwd={cwd}
          onDone={() => {
            setSigningIn(false);
            onCheck();
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {noCli ? (
          <button type="button" onClick={() => BrowserOpenURL(forgeWords("github").cliUrl)} className={BTN_PRIMARY}>
            Get the GitHub CLI
          </button>
        ) : signingIn ? (
          <button
            type="button"
            onClick={() => {
              setSigningIn(false);
              onCheck();
            }}
            className={BTN_SECONDARY}
          >
            Close sign-in
          </button>
        ) : (
          <button type="button" onClick={() => setSigningIn(true)} className={BTN_PRIMARY}>
            Sign in to GitHub
          </button>
        )}
        <button type="button" onClick={onSendIssue} className={BTN_SECONDARY}>
          Send the fix with an issue instead
        </button>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {noCli ? "Once it's installed, come back here to sign in." : "Sign in runs in a terminal here."} An issue
        carries the change as a patch the team can apply as is.
      </p>
    </div>
  );
}
