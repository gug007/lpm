import { openWorktreeOn } from "./diskApi";
import type { DiskItem } from "./diskItems";
import { errorText } from "./errorText";
import { toast } from "./notifications/toast";
import { peerLacks } from "./peer/lacks";
import { useAppStore } from "./store/app";
import { useDisk } from "./store/disk";

/** Lists a leftover worktree in the sidebar under its project, as it is, and shows its
 *  changes. */
export async function openWorktree(machine: string, item: DiskItem): Promise<void> {
  try {
    const name = await openWorktreeOn(machine, item.id);
    if (item.place) void useDisk.getState().lookAgain({ id: item.place, name: item.name });
    await useAppStore.getState().refreshProjects();
    useAppStore.getState().openProjectDetailView(name, "changes");
  } catch (err) {
    const isOlder = peerLacks("disk_open_worktree", err);
    toast.error(isOlder ? "Update lpm on that computer to open it from here." : `Couldn't open it in lpm: ${errorText(err)}`);
  }
}
