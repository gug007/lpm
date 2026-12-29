import { accountLabel } from "../../claudePoolText";
import { useClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import { useProjectClaudeAccounts } from "../../hooks/useProjectClaudeAccounts";
import { peerSlugOf } from "../../peer/markers";
import { claudeNeedsSignIn } from "../../store/accountSignIn";
import { claudeSignedInFirst } from "../../store/claudeAccountPick";
import { okToUseAccount } from "../../store/orgAccountQuestion";
import { LaunchpadAccountMenu } from "./LaunchpadAccountMenu";
import { launchpadAccounts } from "./launchpadAccounts";

interface LaunchpadClaudeAccountProps {
  projectName: string;
  // Picked for this session; null leaves it to the project.
  picked: string | null;
  onPick: (account: string | null) => void;
}

/** The Claude account the launchpad's session starts on, once there is more
 *  than one. An older lpm on a paired computer can't start one on another. */
export function LaunchpadClaudeAccount({ projectName, picked, onPick }: LaunchpadClaudeAccountProps) {
  const host = peerSlugOf(projectName);
  const machine = useClaudeAccountsOf(projectName);
  const own = useProjectClaudeAccounts(projectName, machine)?.current;
  if (!machine || !own || machine.accounts.length === 0) return null;
  const { accounts, pool } = machine;
  if (host && pool?.mainLabel === undefined) return null;

  const pick = async (id: string | null) => {
    if (id !== null) {
      if (!(await claudeSignedInFirst(projectName, id))) return;
      if (!(await okToUseAccount([projectName], id, "session"))) return;
    }
    onPick(id);
  };

  return (
    <LaunchpadAccountMenu
      tool="claude"
      host={host}
      accounts={launchpadAccounts(
        machine,
        (id) => accountLabel(id, pool, accounts),
        (id) => claudeNeedsSignIn(host, machine, id),
      )}
      own={own}
      picked={picked}
      nearAt={pool?.switchAt}
      onPick={(id) => void pick(id)}
    />
  );
}
