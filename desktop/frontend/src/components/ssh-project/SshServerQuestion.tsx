import type { SshQuestion } from "../../hooks/useSshCheck";
import { MACHINE as M } from "../../machineWords";
import { sshAccount, type SshTarget } from "../../peer/sshTarget";
import { HostIdentityWarning } from "../connections/HostIdentityWarning";
import { ServerSetupQuestion } from "../connections/ServerSetupQuestion";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";

// What stands between lpm and a server: one it has never connected to, for the
// person to trust, or one that isn't the one it knows.
export function SshServerQuestion({
  ssh,
  question,
  onTrust,
  onRetry,
  onCancel,
}: {
  ssh: SshTarget;
  question: SshQuestion;
  onTrust: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  if ("need" in question) {
    return (
      <div className="mt-4">
        <ServerSetupQuestion
          need={question.need}
          host={ssh.host}
          account={sshAccount(ssh)}
          onAnswer={onTrust}
          onCancel={onCancel}
        />
      </div>
    );
  }
  const { identity } = question;
  return (
    <div className="mt-4 overflow-y-auto">
      <div role="alert">
        <p className="text-[12px] font-medium text-[var(--text-primary)]">
          {ssh.host} doesn't match the identity {M.thisMachine} saved for it
        </p>
        <HostIdentityWarning name={ssh.host} command={identity.kind === "changed" ? identity.command : null} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={BTN_QUIET}>
          Cancel
        </button>
        <button type="button" onClick={onRetry} className={BTN_PRIMARY}>
          Try again
        </button>
      </div>
    </div>
  );
}
