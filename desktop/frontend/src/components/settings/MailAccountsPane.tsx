import { Fragment, useEffect, useState } from "react";
import { rowProps } from "../../settings-registry";
import { SettingsSection } from "../SettingsSection";
import { BTN_SECONDARY } from "../ui/buttons";
import { MailAccountForm } from "./MailAccountForm";
import { MailAccountRow } from "./MailAccountRow";
import { MailAutomationEditor } from "./MailAutomationEditor";
import type { MailAccount } from "./mailCommands";
import { useSettingsTarget } from "./settingsTarget";
import { useMailAccounts } from "./useMailAccounts";
import { useMailUses } from "./useMailUses";

// Settings › Mail accounts: the Gmail accounts an automation's "An email
// arrives" event listens to, on the machine Settings shows.
export function MailAccountsPane() {
  const { commands, machine } = useSettingsTarget();
  const { accounts, failed, refresh } = useMailAccounts(commands.mail);
  const { uses, refresh: refreshUses } = useMailUses(commands.mail, accounts);
  // Whose form is open: a new account's, or the id of one signing in again.
  const [form, setForm] = useState<"new" | { id: string } | null>(null);
  const adding = form === "new";
  const signingIn = form !== null && form !== "new" ? form.id : null;
  const row = rowProps("mail.accounts");
  const none = accounts?.length === 0;
  const [automating, setAutomating] = useState<MailAccount | null>(null);

  // What was typed for one computer's account isn't for another's.
  useEffect(() => {
    setForm(null);
    setAutomating(null);
  }, [commands.mail]);
  // The form shown with no account stays open if one turns up from elsewhere
  // while it's being filled in.
  useEffect(() => {
    if (none) setForm("new");
  }, [none]);

  const done = () => {
    setForm(null);
    void refresh();
  };

  return (
    <SettingsSection
      id={row.id}
      title="Gmail"
      description="An automation can start when an email arrives. lpm signs in to Gmail itself, so there's nothing to install. It only reads, leaving mail unread, and listens only while an automation uses the account."
      actions={
        accounts && !none && !adding ? (
          <button type="button" onClick={() => setForm("new")} className={BTN_SECONDARY}>
            Add account
          </button>
        ) : undefined
      }
    >
      {accounts === null && (
        <p className="px-4 py-3 text-[12px] text-[var(--text-muted)]">
          {failed ? "Couldn't read the mail accounts. Trying again…" : "Checking…"}
        </p>
      )}
      {accounts?.map((account) => (
        <Fragment key={account.id}>
          <MailAccountRow
            account={account}
            mail={commands.mail}
            uses={uses?.accounts[account.id] ?? null}
            others={accounts.length > 1}
            onNewAutomation={() => setAutomating(account)}
            onSignIn={signingIn === account.id ? undefined : () => setForm({ id: account.id })}
            onRemove={() => commands.mail.remove(account.id).then(refresh)}
          />
          {signingIn === account.id && (
            <MailAccountForm
              mail={commands.mail}
              account={account}
              onAdded={done}
              onCancel={() => setForm(null)}
            />
          )}
        </Fragment>
      ))}
      {(adding || none) && (
        <MailAccountForm
          mail={commands.mail}
          onAdded={done}
          onCancel={none ? undefined : () => setForm(null)}
        />
      )}
      {automating && (
        <MailAutomationEditor
          account={automating}
          slug={machine.kind === "peer" ? machine.slug : undefined}
          onClose={() => setAutomating(null)}
          onSaved={() => {
            refreshUses();
            void refresh();
          }}
        />
      )}
    </SettingsSection>
  );
}
