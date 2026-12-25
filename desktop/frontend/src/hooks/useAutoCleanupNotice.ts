import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { AUTO_CLEANUP_DONE, DISK_LOW, PEER_AUTO_CLEANUP_DONE, PEER_DISK_LOW } from "../autoCleanup";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { useDisk } from "../store/disk";

interface Notice {
  slug?: string;
  title: string;
  body: string;
}

/** Says what lpm cleaned up by itself, or that a disk is getting full, here or on
 *  a connected computer. It waits to be read: it comes while nobody is around. */
export function useAutoCleanupNotice(): void {
  useEffect(() => {
    const show = ({ slug = "", title, body }: Notice) => {
      toast.success(title, {
        id: `auto-cleanup:${slug}`,
        description: body,
        duration: Infinity,
        event: "diskCleanup",
        action: {
          label: "See what was cleaned",
          onClick: () => {
            useDisk.getState().showLast(slug);
            useAppStore.getState().setView("disk");
          },
        },
      });
    };
    const warn = ({ slug = "", title, body }: Notice) => {
      toast.warning(title, {
        id: `disk-low:${slug}`,
        description: body,
        event: "diskLow",
        action: {
          label: "Free up space",
          onClick: () => {
            if (slug !== useDisk.getState().machine) void useDisk.getState().scan(slug);
            useAppStore.getState().setView("disk");
          },
        },
      });
    };
    const offs = [
      EventsOn(AUTO_CLEANUP_DONE, show),
      EventsOn(PEER_AUTO_CLEANUP_DONE, show),
      EventsOn(DISK_LOW, warn),
      EventsOn(PEER_DISK_LOW, warn),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}
