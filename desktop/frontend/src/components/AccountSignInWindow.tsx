import { closeAccountSignIn, useAccountSignIn } from "../store/accountSignIn";
import { ClaudeAccountSignIn } from "./ClaudeAccountSignIn";
import { CodexAccountSignIn } from "./CodexAccountSignIn";
import { useClaudeAccountsSource } from "./settings/useClaudeAccountsSource";
import { useMachineCodexAccounts } from "../store/codexAccounts";

/** The sign-in window an account menu or the sidebar opens. */
export function AccountSignInWindow() {
  const asked = useAccountSignIn((s) => s.asked);
  const host = asked?.host ?? null;
  const claude = useClaudeAccountsSource(host);
  const codex = useMachineCodexAccounts(host);
  if (!asked) return null;
  if (asked.tool === "codex") {
    return codex && <CodexAccountSignIn host={host} machine={codex} account={asked.account} onClose={closeAccountSignIn} />;
  }
  return claude && <ClaudeAccountSignIn source={claude} account={asked.account} onClose={closeAccountSignIn} />;
}
