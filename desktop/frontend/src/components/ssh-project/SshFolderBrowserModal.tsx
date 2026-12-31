import { useEffect } from "react";
import { useSshFolders } from "../../hooks/useSshFolders";
import type { SshTarget } from "../../peer/sshTarget";
import { FolderListModal } from "../FolderListModal";
import { SshServerQuestion } from "./SshServerQuestion";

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

  const question = need ? { need } : identity ? { identity } : null;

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
      {question ? (
        <SshServerQuestion
          ssh={ssh}
          question={question}
          onTrust={() => void trust()}
          onRetry={() => void retry()}
          onCancel={onClose}
        />
      ) : undefined}
    </FolderListModal>
  );
}
