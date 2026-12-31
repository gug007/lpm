import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { AUTO_CLEANUP_DONE, DISK_LOW, PEER_AUTO_CLEANUP_DONE, PEER_DISK_LOW } from "../autoCleanup";
import { cleanUpFromNowOn } from "../cleanUpFromNowOn";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { useDisk } from "../store/disk";

interface Notice {
  slug?: string;
  title: string;
  body: string;
  // Automatic cleanup is off there and can be turned on from here.
  automaticOff?: boolean;
  // What came of turning it on from the alert, which it takes the place of.
  asked?: boolean;
}

const openDisk = () => useAppStore.getState().setView("disk");
const alertId = (slug: string) => `disk-low:${slug}`;

const seeSettings = (slug: string) => ({
  label: "See settings",
  onClick: () => {
    useDisk.getState().showAutomatic(slug);
    openDisk();
  },
});

async function turnOn(slug: string) {
  const id = alertId(slug);
  toast.loading("Cleaning up…", {
    id,
    description: "Only what comes back by itself and wasn't used lately. You can keep working.",
    event: "diskLow",
  });
  try {
    if (await cleanUpFromNowOn(slug)) return;
    toast.success("Automatic cleanup is on", {
      id,
      description: "It starts once nobody is at the computer.",
      event: "diskLow",
      action: seeSettings(slug),
    });
  } catch (err) {
    toast.error("Couldn't turn on automatic cleanup", { id, description: errorText(err), event: "diskLow" });
  }
}

/** Says what lpm cleaned up by itself, or that a disk is getting full, here or on
 *  a connected computer. It waits to be read: it comes while nobody is around. */
export function useAutoCleanupNotice(): void {
  useEffect(() => {
    const show = ({ slug = "", title, body, asked }: Notice) => {
      if (asked) {
        toast.success(title, { id: alertId(slug), description: body, duration: Infinity, event: "diskLow", action: seeSettings(slug) });
        return;
      }
      toast.success(title, {
        id: `auto-cleanup:${slug}`,
        description: body,
        duration: Infinity,
        event: "diskCleanup",
        action: {
          label: "See what was cleaned",
          onClick: () => {
            useDisk.getState().showLast(slug);
            openDisk();
          },
        },
      });
    };
    const warn = ({ slug = "", title, body, automaticOff }: Notice) => {
      toast.warning(title, {
        id: alertId(slug),
        description: body,
        event: "diskLow",
        action: {
          label: "Free up space",
          onClick: () => {
            useDisk.getState().show(slug);
            openDisk();
          },
        },
        ...(automaticOff && {
          actions: [{ label: "Clean up automatically", staysOpen: true, onClick: () => void turnOn(slug) }],
        }),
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
