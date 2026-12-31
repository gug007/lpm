import { useEffect } from "react";
import { HardDrive } from "lucide-react";
import { AGENT_STATE_TONE } from "../agentStatus";
import type { SidebarNavEntry } from "../components/SidebarNavRow";
import { formatDisk } from "../formatDisk";
import { openMainView } from "../openMainView";
import { useAppStore } from "../store/app";
import { followDiskRoom, useDiskRoom } from "../store/diskRoom";

/** The sidebar footer's Disk space row, which says what is free while the disk is low. */
export function useDiskNavEntry(): SidebarNavEntry {
  const active = useAppStore((s) => s.view === "disk");
  const free = useDiskRoom((s) => s.free);
  useEffect(followDiskRoom, []);
  const low = free === null ? "" : `${formatDisk(free)} free`;
  return {
    id: "disk",
    label: "Disk space",
    icon: <HardDrive size={14} strokeWidth={2} />,
    active,
    onSelect: () => openMainView("disk"),
    description: "Free up space from builds, installed packages, old test runs and caches.",
    trailing: low ? (
      <span className={`text-[10px] font-medium tabular-nums ${AGENT_STATE_TONE["needs-you"]}`}>{low}</span>
    ) : undefined,
    menuSignal: low ? "needs-you" : undefined,
    menuHints: low ? [`only ${low} on the disk`] : [],
  };
}
