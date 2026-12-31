import { useCallback, useEffect, useRef, useState } from "react";
import { PeerInvoke } from "../../bridge/commands";
import { folderError } from "../folderPath";
import { errorText } from "../hooks/useJobCommands";
import { FolderListModal, type FolderListing } from "./FolderListModal";

// Browse a paired Mac's filesystem to pick a folder there. Lists directories a
// level at a time over the peer proxy (`list_dirs`), starting at the host's
// $HOME. Used by the remote add-project flow — both to adopt an existing folder
// as a project and to choose a clone destination.
export function RemoteFolderBrowserModal({
  open,
  slug,
  alias,
  title,
  confirmLabel,
  onChoose,
  onClose,
}: {
  open: boolean;
  slug: string;
  alias: string;
  title?: string;
  confirmLabel?: string;
  onChoose: (hostPath: string) => void;
  onClose: () => void;
}) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Typing asks for one folder after another: only the last one counts.
  const asked = useRef(0);

  const load = useCallback(
    async (path: string) => {
      const ask = ++asked.current;
      setLoading(true);
      setError("");
      try {
        const result = (await PeerInvoke(slug, "list_dirs", { path })) as FolderListing;
        if (asked.current === ask) setListing(result);
      } catch (err) {
        if (asked.current === ask) setError(folderError(errorText(err), path, alias));
      } finally {
        if (asked.current === ask) setLoading(false);
      }
    },
    [slug, alias],
  );

  useEffect(() => {
    if (!open) {
      asked.current++;
      setListing(null);
      setError("");
      return;
    }
    void load("");
  }, [open, load]);

  return (
    <FolderListModal
      open={open}
      title={title ?? `Choose a folder on ${alias}`}
      listing={listing}
      loading={loading}
      error={error}
      confirmLabel={confirmLabel}
      onOpenFolder={(path) => void load(path)}
      onChoose={onChoose}
      onClose={onClose}
    />
  );
}
