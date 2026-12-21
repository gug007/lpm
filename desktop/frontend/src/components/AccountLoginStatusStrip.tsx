import { Check, CircleAlert } from "lucide-react";
import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { copyToClipboard } from "../copyToClipboard";
import { toast } from "../notifications/toast";
import { sameLoginLine, signedInLine, waitingLine, type AccountLoginStatus } from "../accountLoginStatus";
import { Spinner } from "./settings/Spinner";

interface AccountLoginStatusStripProps {
  tool: AccountTool;
  status: AccountLoginStatus;
  // Signed in as asked: nothing left to wait for.
  done: boolean;
  // The sign-in stopped running.
  ended: boolean;
  // The link to sign in with, for opening somewhere else than the browser.
  link: string | null;
  // Starts the sign-in over, offered while the login is still another profile's
  // and once the sign-in stopped without one.
  onRetry: () => void;
}

type Step = "done" | "shared" | "stopped" | "waiting";

const ACCENT: Record<Step, string> = { done: "green", shared: "orange", stopped: "orange", waiting: "blue" };

const LINE: Record<Step, (status: AccountLoginStatus, tool: AccountTool) => string> = {
  done: signedInLine,
  shared: sameLoginLine,
  stopped: () => "The sign-in stopped before it finished",
  waiting: waitingLine,
};

const HINT: Partial<Record<Step, (site: string) => string>> = {
  shared: (site) => `Switch accounts on ${site} and sign in again, or open the link in a private window.`,
  waiting: () => "For a different one, open the link in a private window.",
};

const ACTION =
  "shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]";

function stepOf(status: AccountLoginStatus, done: boolean, ended: boolean): Step {
  if (done) return "done";
  if (status.signedIn && status.sameAsName) return "shared";
  return ended ? "stopped" : "waiting";
}

async function copyLink(link: string) {
  if (await copyToClipboard(link)) toast.success("Link copied. Open it in a private window");
}

export function AccountLoginStatusStrip({ tool, status, done, ended, link, onRetry }: AccountLoginStatusStripProps) {
  const step = stepOf(status, done, ended);
  const stuck = step === "shared" || step === "stopped";
  const { site } = ACCOUNT_TOOLS[tool];
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2 text-xs font-medium"
      style={{
        backgroundColor: `color-mix(in srgb, var(--accent-${ACCENT[step]}) 9%, transparent)`,
        color: `var(--accent-${ACCENT[step]}-text)`,
      }}
    >
      {step === "done" && <Check size={14} strokeWidth={2.25} />}
      {step === "waiting" && <Spinner size={12} />}
      {stuck && <CircleAlert size={14} strokeWidth={2.25} className="shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="truncate">{LINE[step](status, tool)}</p>
        {HINT[step] && (
          <p className="mt-0.5 font-normal leading-snug text-[var(--text-secondary)]">
            Your browser signs in with the {site} account it's already on. {HINT[step](site)}
          </p>
        )}
      </div>
      {step !== "done" && link && (
        <button type="button" onClick={() => void copyLink(link)} className={ACTION}>
          Copy link
        </button>
      )}
      {stuck && (
        <button type="button" onClick={onRetry} className={ACTION}>
          Sign in again
        </button>
      )}
    </div>
  );
}
