import { MAIN_LOGIN } from "../../claudePoolText";
import type { LaunchpadAccount } from "./LaunchpadAccountRows";

interface Logins {
  accounts: { id: string }[];
  statuses: Record<string, { signedIn: boolean; sameAs?: string }>;
}

/** The main login and the added accounts, as the launchpad's menu lists them. */
export function launchpadAccounts(
  { accounts, statuses }: Logins,
  label: (id: string) => string,
  signsIn: (id: string) => boolean,
): LaunchpadAccount[] {
  return [MAIN_LOGIN, ...accounts.map((a) => a.id)].map((id) => {
    const { signedIn, sameAs } = statuses[id] ?? {};
    return { id, label: label(id), signedIn: signedIn !== false, signsIn: signsIn(id), sameAsName: sameAs && label(sameAs) };
  });
}
