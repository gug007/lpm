import { useState } from "react";
import { toast } from "../../notifications/toast";
import { BTN_SECONDARY } from "../ui/buttons";
import type { MailAccount, MailCommands } from "./mailCommands";
import { MailRemoveDialog } from "./MailRemoveDialog";
import { isUnused, offWords, type MailUse } from "./mailUses";

const STATES: Record<MailAccount["state"], { dot: string; text: string }> = {
  listening: { dot: "bg-[var(--accent-green)]", text: "Listening for new mail" },
  connecting: { dot: "animate-pulse bg-[var(--accent-amber)]", text: "Connecting…" },
  off: { dot: "bg-[var(--text-muted)]", text: "" },
  problem: { dot: "bg-[var(--accent-red)]", text: "Can't listen" },
};

// One connected account: whether lpm is listening to it now, and why not. One
// whose app password stopped working can be signed in to again, and one nothing
// uses yet offers the automation it's for.
export function MailAccountRow({
  account,
  mail,
  uses,
  others,
  onSignIn,
  onNewAutomation,
  onRemove,
}: {
  account: MailAccount;
  mail: MailCommands;
  // The automations that start from its mail, null while that isn't known.
  uses: MailUse[] | null;
  // Whether there are other accounts to listen to.
  others: boolean;
  // Absent while its form is already open.
  onSignIn?: () => void;
  onNewAutomation: () => void;
  onRemove: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const state = STATES[account.state] ?? STATES.off;
  const remove = async () => {
    setBusy(true);
    try {
      await onRemove();
    } catch (err) {
      toast.error("Couldn't remove the account", { description: String(err) });
      setBusy(false);
      setAsking(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3" data-mail-account={account.id}>
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{account.name}</p>
        {account.name !== account.address && (
          <p className="truncate text-[11px] text-[var(--text-muted)]">{account.address}</p>
        )}
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${state.dot}`} />
          {state.text || offWords(uses)}
        </p>
        {account.state === "problem" && account.problem && (
          <p className="mt-1 text-[11px] leading-snug text-[var(--accent-amber-text)]">{account.problem}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {account.state === "problem" && account.signInAgain && onSignIn && (
          <button type="button" onClick={onSignIn} disabled={busy} className={BTN_SECONDARY}>
            Sign in again
          </button>
        )}
        {isUnused(account, uses) && (
          <button type="button" onClick={onNewAutomation} disabled={busy} className={BTN_SECONDARY}>
            New automation
          </button>
        )}
        <button type="button" onClick={() => setAsking(true)} disabled={busy} className={BTN_SECONDARY}>
          Remove
        </button>
      </div>
      {asking && (
        <MailRemoveDialog
          account={account}
          mail={mail}
          others={others}
          busy={busy}
          onCancel={() => !busy && setAsking(false)}
          onRemove={() => void remove()}
        />
      )}
    </div>
  );
}
