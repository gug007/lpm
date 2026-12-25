import { useCallback, useEffect, useState } from "react";
import { PeerInvoke } from "../../bridge/commands";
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

  const load = useCallback(
    async (path: string) => {
      setLoading(true);
      setError("");
      try {
        const result = (await PeerInvoke(slug, "list_dirs", { path })) as FolderListing;
        setListing(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err ?? "Couldn't open folder"));
      } finally {
        setLoading(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    if (!open) {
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
