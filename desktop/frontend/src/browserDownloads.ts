import { RevealInFinder } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { revealLabel } from "./machineWords";
import { toast } from "./notifications/toast";

/** A browser tab's download, as browser_downloads.rs tells it. */
export interface BrowserDownload {
  key: number;
  /** The browser tab whose page it's for. */
  tab: string;
  name: string;
  path: string;
  phase: "started" | "done" | "failed" | "dropped";
  reason: string;
}

// One that takes less is only told of once it's done.
const LONG_MS = 1000;

/** Tells of the files the browser tabs' pages download, until what's returned is called. */
export function watchBrowserDownloads(): () => void {
  const waiting = new Map<number, ReturnType<typeof setTimeout>>();
  const idOf = (key: number) => `browser-download:${key}`;

  const stop = EventsOn("browser-download", (download?: BrowserDownload) => {
    if (!download) return;
    const { key, name, path, phase, reason } = download;
    const id = idOf(key);
    if (phase === "started") {
      waiting.set(
        key,
        setTimeout(() => toast.loading(`Downloading ${name}`, { id }), LONG_MS),
      );
      return;
    }
    clearTimeout(waiting.get(key));
    waiting.delete(key);
    if (phase === "done") {
      toast.success(`Downloaded ${name}`, {
        id,
        description: "It's in your Downloads folder.",
        action: {
          label: revealLabel(),
          onClick: () => void RevealInFinder(path).catch((err: unknown) => toast.error(`Couldn't show ${name}: ${err}`)),
        },
      });
    } else if (phase === "failed") {
      toast.error(`Couldn't download ${name}`, { id, description: reason || "It stopped before it was done." });
    } else {
      toast.dismiss(id);
    }
  });

  return () => {
    stop();
    waiting.forEach(clearTimeout);
  };
}
