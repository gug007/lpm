import { toast } from "../../../notifications/toast";
import type { ClaudeAccount } from "../../../types";
import { AddAccountModal } from "../../AddAccountModal";
import { ClaudeAccountSignIn } from "../../ClaudeAccountSignIn";
import { useClaudeAccountsSource } from "../../settings/useClaudeAccountsSource";

export type JobAccountDialog = { kind: "add" } | { kind: "signIn"; account: ClaudeAccount } | null;

// Adding a Claude account and signing in to one from the automation editor,
// the way Settings does it, so the automation is never left behind.
export function JobAccountDialogs({
  dialog,
  host,
  onAdded,
  onClose,
}: {
  dialog: JobAccountDialog;
  host: string | null;
  onAdded: (account: ClaudeAccount) => void;
  onClose: () => void;
}) {
  const source = useClaudeAccountsSource(host);
  if (!source || !dialog) return null;

  if (dialog.kind === "add") {
    return (
      <AddAccountModal
        tool="claude"
        takenNames={["Main login", ...source.accounts.map((a) => a.label)]}
        onClose={onClose}
        onAdd={async (label) => {
          try {
            onAdded(await source.add(label));
          } catch (err) {
            toast.error(`Failed to add account: ${String(err)}`);
          }
        }}
      />
    );
  }

  return <ClaudeAccountSignIn source={source} account={dialog.account} onClose={onClose} />;
}
