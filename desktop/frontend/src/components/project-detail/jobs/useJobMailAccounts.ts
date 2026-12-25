import { mailAccountsOf, useMailStatus } from "../../../store/mailStatus";
import type { MailAccount } from "../../settings/mailCommands";
import type { JobComputer } from "./useJobComputer";

// The mail accounts of the computer an automation runs on, as last asked:
// undefined until then, null while it can't be asked.
export function useJobMailAccounts({ slug, reachable }: JobComputer): MailAccount[] | null | undefined {
  const accounts = useMailStatus((s) => mailAccountsOf(s, slug));
  return reachable === false ? null : accounts;
}
