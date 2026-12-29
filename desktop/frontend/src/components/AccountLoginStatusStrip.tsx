import { Check, CircleAlert } from "lucide-react";
import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { copyToClipboard } from "../copyToClipboard";
import { toast } from "../notifications/toast";
import {
  changedHint,
  changedLine,
  sameLoginLine,
  signedInLine,
  waitingLine,
  type AccountLoginStatus,
} from "../accountLoginStatus";
import { Spinner } from "./settings/Spinner";

interface AccountLoginStatusStripProps {
  tool: AccountTool;
  account: string;
  // The projects set to the account, by name.
  projects: string[];
  status: AccountLoginStatus;
  // Signed in as asked: nothing left to wait for.
  done: boolean;
  // The email the account had, once it has signed in with another.
  changedFrom: string | null;
  // The sign-in stopped running.
  ended: boolean;
  // The link to sign in with, for opening somewhere else than the browser.
  link: string | null;
  // Starts the sign-in over, offered while the login is still another profile's,
  // once it isn't the one the account had, and once the sign-in stopped without
  // one.
  onRetry: () => void;
}

type Step = "done" | "changed" | "shared" | "stopped" | "waiting";

const ACCENT: Record<Step, string> = {
  done: "green",
  changed: "orange",
  shared: "orange",
  stopped: "orange",
  waiting: "blue",
};

const LINE: Record<Exclude<Step, "changed">, (status: AccountLoginStatus, tool: AccountTool) => string> = {
  done: signedInLine,
  shared: sameLoginLine,
  stopped: () => "The sign-in stopped before it finished",
  waiting: waitingLine,
};

const SIGNS_IN = (site: string) => `Your browser signs in with the ${site} account it's already on.`;

const HINT: Partial<Record<Step, (site: string) => string>> = {
  shared: (site) =>
    `${SIGNS_IN(site)} Switch accounts on ${site} and sign in again, or open the link in a private window.`,
  waiting: (site) => `${SIGNS_IN(site)} For a different one, open the link in a private window.`,
};

const ACTION =
  "shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]";

function stepOf(status: AccountLoginStatus, done: boolean, changed: boolean, ended: boolean): Step {
  if (done) return changed ? "changed" : "done";
  if (status.signedIn && status.sameAsName) return "shared";
  return ended ? "stopped" : "waiting";
}

async function copyLink(link: string) {
  if (await copyToClipboard(link)) toast.success("Link copied. Open it in a private window");
}

export function AccountLoginStatusStrip({
  tool,
  account,
  projects,
  status,
  done,
  changedFrom,
  ended,
  link,
  onRetry,
}: AccountLoginStatusStripProps) {
  const step = stepOf(status, done, !!changedFrom, ended);
  const stuck = step === "changed" || step === "shared" || step === "stopped";
  const hint = step === "changed" ? changedHint(projects, tool) : HINT[step]?.(ACCOUNT_TOOLS[tool].site);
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
        {step === "changed" ? (
          <p className="wrap-anywhere">{changedLine(account, changedFrom ?? "", status)}</p>
        ) : (
          <p className="truncate">{LINE[step](status, tool)}</p>
        )}
        {hint && <p className="mt-0.5 font-normal leading-snug text-[var(--text-secondary)]">{hint}</p>}
      </div>
      {!done && link && (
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
