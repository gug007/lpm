import type { DiskItem } from "../diskItems";
import { useAppStore } from "../store/app";
import { useDisk } from "../store/disk";

/** The folder of the project `item` is in, when it's on this computer. */
export function useDiskRoot(item: DiskItem): string | undefined {
  const isHere = useDisk((s) => s.machine === "");
  const root = useAppStore((s) => s.projects.find((p) => p.name === item.project)?.root);
  return isHere && item.project ? root : undefined;
}
