import { useState } from "react";
import { FolderPlus } from "lucide-react";
import { BrowseFolder } from "../../../bridge/commands";
import { errorText } from "../../errorText";
import { toast } from "../../notifications/toast";
import { peerLacks } from "../../peer/lacks";
import { peerAlias, usePeerState } from "../../peer/usePeerState";
import { useDisk } from "../../store/disk";
import { RemoteFolderBrowserModal } from "../RemoteFolderBrowserModal";

const TITLE = "Choose a folder lpm may empty";

/** Adds a folder only its owner knows is throwaway. Nothing goes from it until
 *  it's ticked and cleaned. */
export function DiskAddFolder({ machine }: { machine: string }) {
  const { state } = usePeerState();
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const alias = peerAlias(state.peers, machine);

  const add = async (path: string) => {
    setPicking(false);
    if (!path) return;
    setAdding(true);
    try {
      await useDisk.getState().addFolder(path);
    } catch (err) {
      toast.error("Couldn't add that folder", {
        description: peerLacks("disk_add_folder", err) ? `Update lpm on ${alias} first.` : errorText(err),
      });
    } finally {
      setAdding(false);
    }
  };
  const choose = async () => (machine ? setPicking(true) : add(String(await BrowseFolder("", TITLE))));

  return (
    <>
      <button
        type="button"
        disabled={adding}
        onClick={() => void choose()}
        className="flex min-h-12 w-full items-center gap-3.5 rounded-xl py-2 pl-4 pr-2.5 text-left text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-blue)] disabled:opacity-60"
      >
        <FolderPlus size={15} className="shrink-0" />
        {adding ? "Checking the folder…" : "Add a folder…"}
      </button>
      {machine && (
        <RemoteFolderBrowserModal
          open={picking}
          slug={machine}
          alias={alias}
          title={TITLE}
          confirmLabel="Add folder"
          onChoose={(path) => void add(path)}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}
