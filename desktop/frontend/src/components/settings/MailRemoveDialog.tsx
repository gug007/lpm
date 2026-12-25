import { useEffect, useState } from "react";
import { plural } from "../../projectArchive";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import type { MailAccount, MailCommands } from "./mailCommands";
import { carryOnWords, stopWords, whenRemoved, type MailUses } from "./mailUses";

const MAX_LISTED = 6;

// Asked before a mail account goes: which automations stop with it, as of now,
// and that its app password can't be had back.
export function MailRemoveDialog({
  account,
  mail,
  others,
  busy,
  onCancel,
  onRemove,
}: {
  account: MailAccount;
  mail: MailCommands;
  // Whether there are other accounts to listen to.
  others: boolean;
  busy: boolean;
  onCancel: () => void;
  onRemove: () => void;
}) {
  // Undefined until answered, null when it can't be.
  const [uses, setUses] = useState<MailUses | null | undefined>(undefined);
  useEffect(() => {
    let gone = false;
    mail.uses().then(
      (now) => !gone && setUses(now),
      () => !gone && setUses(null),
    );
    return () => {
      gone = true;
    };
  }, [mail]);

  const known = uses?.accounts[account.id];
  const { stop, carryOn } = whenRemoved(known ?? [], others);
  const listed = stop.length > MAX_LISTED + 1 ? stop.slice(0, MAX_LISTED) : stop;

  return (
    <ConfirmDialog
      open
      title={`Remove ${account.name}?`}
      widthClassName="w-[400px]"
      body={
        <div className="space-y-3">
          {uses === undefined && (
            <p className="text-[var(--text-muted)]" role="status">
              Checking which automations use it…
            </p>
          )}
          {uses !== undefined && !known && (
            <p>lpm couldn't check which automations start from its mail. Any that do will stop.</p>
          )}
          {stop.length > 0 && (
            <div>
              <p>{stopWords(stop)}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                {listed.map((use, i) => (
                  <li key={`${use.id}-${use.project}-${i}`} className="break-words">
                    <span className="text-[var(--text-primary)]">{use.label}</span>
                    <span className="text-[var(--text-muted)]">
                      {use.project && ` in ${use.project}`}
                      {use.paused && !stop.every((u) => u.paused) && " (paused)"}
                    </span>
                  </li>
                ))}
                {listed.length < stop.length && <li>{stop.length - listed.length} more</li>}
              </ul>
            </div>
          )}
          {carryOn.length > 0 && <p>{carryOnWords(carryOn)}</p>}
          {known && uses!.unreadable > 0 && (
            <p className="text-[var(--accent-amber-text)]">
              {plural(uses!.unreadable, "automation")} couldn't be read, so lpm can't say whether{" "}
              {uses!.unreadable === 1 ? "it uses" : "they use"} this account.
            </p>
          )}
          <p>lpm forgets the app password too. Google won't show it again, so coming back needs a new one.</p>
        </div>
      }
      confirmLabel={busy ? "Removing…" : "Remove"}
      variant="destructive"
      disabled={busy || uses === undefined}
      onCancel={onCancel}
      onConfirm={onRemove}
    />
  );
}
