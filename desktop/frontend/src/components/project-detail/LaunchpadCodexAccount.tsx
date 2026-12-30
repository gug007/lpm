import { projectCodexAccount } from "../../codexProjectAccount";
import { useKnownCodexAccountsOf } from "../../hooks/useCodexAccountsOf";
import { peerSlugOf } from "../../peer/markers";
import { codexNeedsSignIn } from "../../store/accountSignIn";
import { useAppStore } from "../../store/app";
import { codexSignedInFirst } from "../../store/codexAccountPick";
import { codexAccountLabel } from "../../store/codexAccounts";
import { LaunchpadAccountMenu } from "./LaunchpadAccountMenu";
import { launchpadAccounts } from "./launchpadAccounts";

interface LaunchpadCodexAccountProps {
  projectName: string;
  // Picked for this session; null leaves it to the project.
  picked: string | null;
  onPick: (account: string | null) => void;
}

/** The Codex account the launchpad's session starts on, once there is more
 *  than one. An older lpm on a paired computer can't start one on another. */
export function LaunchpadCodexAccount({ projectName, picked, onPick }: LaunchpadCodexAccountProps) {
  const host = peerSlugOf(projectName);
  const machine = useKnownCodexAccountsOf(projectName);
  const projects = useAppStore((s) => s.projects);
  const project = projects.find((p) => p.name === projectName);
  if (!machine || !project || machine.accounts.length === 0) return null;
  if (host && machine.mainLabel === undefined) return null;
  const own = projectCodexAccount(project, projects, machine.accounts);
  if (!own) return null;

  const pick = async (id: string | null) => {
    if (id !== null && !(await codexSignedInFirst(host, id))) return;
    onPick(id);
  };

  return (
    <LaunchpadAccountMenu
      tool="codex"
      host={host}
      accounts={launchpadAccounts(
        machine,
        (id) => codexAccountLabel(id, machine),
        (id) => codexNeedsSignIn(machine, id),
      )}
      own={own}
      picked={picked}
      onPick={(id) => void pick(id)}
    />
  );
}
