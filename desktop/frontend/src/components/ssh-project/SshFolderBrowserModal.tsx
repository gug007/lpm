import { useEffect } from "react";
import { useSshFolders } from "../../hooks/useSshFolders";
import { sshAccount, type SshTarget } from "../../peer/sshTarget";
import { MACHINE as M } from "../../machineWords";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { FolderListModal } from "../FolderListModal";
import { HostIdentityWarning } from "../connections/HostIdentityWarning";
import { ServerSetupQuestion } from "../connections/ServerSetupQuestion";

// Picks a folder on a server that has no lpm, read over the SSH connection the
// project would use. Mounted while it's open, so closing it ends the connection.
export function SshFolderBrowserModal({
  ssh,
  startPath,
  onChoose,
  onClose,
}: {
  ssh: SshTarget;
  startPath: string;
  onChoose: (path: string) => void;
  onClose: () => void;
}) {
  const { listing, loading, error, need, identity, start, openFolder, retry, trust } = useSshFolders(ssh);

  useEffect(() => {
    void start(startPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const question = need && (
    <div className="mt-4">
      <ServerSetupQuestion
        need={need}
        host={ssh.host}
        account={sshAccount(ssh)}
        onAnswer={() => void trust()}
        onCancel={onClose}
      />
    </div>
  );
  const changed = identity && (
    <div className="mt-4 overflow-y-auto">
      <div role="alert">
        <p className="text-[12px] font-medium text-[var(--text-primary)]">
          {ssh.host} doesn't match the identity {M.thisMachine} saved for it
        </p>
        <HostIdentityWarning name={ssh.host} command={identity.kind === "changed" ? identity.command : null} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className={BTN_QUIET}>
          Cancel
        </button>
        <button type="button" onClick={() => void retry()} className={BTN_PRIMARY}>
          Try again
        </button>
      </div>
    </div>
  );

  return (
    <FolderListModal
      open
      title={`Choose a folder on ${ssh.host}`}
      listing={listing ?? null}
      loading={loading}
      error={error}
      note={listing?.note}
      loadingText={`Connecting to ${ssh.host}…`}
      onOpenFolder={(path) => void openFolder(path)}
      onRetry={() => void retry()}
      onChoose={onChoose}
      onClose={onClose}
    >
      {question || changed || undefined}
    </FolderListModal>
  );
}
