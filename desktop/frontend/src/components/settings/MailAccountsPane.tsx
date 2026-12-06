import { useState } from "react";
import { rowProps } from "../../settings-registry";
import { SettingsSection } from "../SettingsSection";
import { BTN_SECONDARY } from "../ui/buttons";
import { MailAccountForm } from "./MailAccountForm";
import { MailAccountRow } from "./MailAccountRow";
import { useSettingsTarget } from "./settingsTarget";
import { useMailAccounts } from "./useMailAccounts";

// Settings › Mail accounts: the Gmail accounts an automation's "An email
// arrives" event listens to, on the machine Settings shows.
export function MailAccountsPane() {
  const { commands } = useSettingsTarget();
  const { accounts, refresh } = useMailAccounts(commands.mail);
  const [adding, setAdding] = useState(false);
  const row = rowProps("mail.accounts");
  const none = accounts?.length === 0;

  return (
    <SettingsSection
      id={row.id}
      title="Gmail"
      description="An automation can start when an email arrives. lpm signs in to Gmail itself, so there's nothing to install. It only reads, leaving mail unread, and listens only while an automation uses the account."
      actions={
        accounts && !none && !adding ? (
          <button type="button" onClick={() => setAdding(true)} className={BTN_SECONDARY}>
            Add account
          </button>
        ) : undefined
      }
    >
      {accounts === null && <p className="px-4 py-3 text-[12px] text-[var(--text-muted)]">Checking…</p>}
      {accounts?.map((account) => (
        <MailAccountRow
          key={account.id}
          account={account}
          onRemove={() => commands.mail.remove(account.id).then(refresh)}
        />
      ))}
      {(adding || none) && (
        <MailAccountForm
          mail={commands.mail}
          onAdded={() => {
            setAdding(false);
            void refresh();
          }}
          onCancel={none ? undefined : () => setAdding(false)}
        />
      )}
    </SettingsSection>
  );
}
