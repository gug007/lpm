import { create } from "zustand";
import { DiskLow } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { DISK_ROOM_CHANGED } from "../autoCleanup";

interface DiskRoomState {
  // What is free while this computer's disk is low, by the rule of the alert; null
  // from when there's clearly room again (src-tauri/src/disk/auto/room.rs).
  free: number | null;
}

export const useDiskRoom = create<DiskRoomState>(() => ({ free: null }));

/** Follows whether this computer's disk is low. Returns how to stop. */
export function followDiskRoom(): () => void {
  let heard = false;
  const say = (free: unknown) => useDiskRoom.setState({ free: typeof free === "number" ? free : null });
  const off = EventsOn(DISK_ROOM_CHANGED, (free: unknown) => {
    heard = true;
    say(free);
  });
  const ask = async () => {
    const free = await DiskLow();
    if (!heard) say(free);
  };
  void ask().catch(() => {});
  return off;
}
