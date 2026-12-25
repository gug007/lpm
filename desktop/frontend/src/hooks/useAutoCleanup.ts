import { useCallback, useEffect, useState } from "react";
import { DiskAuto, PeerInvoke } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { AUTO_CLEANUP_CHANGED, DEFAULT_AUTO_CLEANUP, type AutoCleanup, type AutoCleanupStatus } from "../autoCleanup";
import { toast } from "../notifications/toast";
import { useEditableHostSettings } from "../peer/useHostSettings";
import { useSettingsStore } from "../store/settings";

/** Cleaning up by itself on one computer ("" for this one): what was chosen,
 *  null until a paired one says, and how it's going. */
export function useAutoCleanup(machine: string) {
  const own = useSettingsStore((s) => s.autoCleanup);
  const updateOwn = useSettingsStore((s) => s.update);
  const [host, updateHost] = useEditableHostSettings(machine || null);
  const [status, setStatus] = useState<AutoCleanupStatus | null>(null);
  const settings = machine && !host ? null : ((machine ? host?.autoCleanup : own) ?? DEFAULT_AUTO_CLEANUP);

  useEffect(() => {
    let gone = false;
    const read = async () => {
      const said = await (machine ? PeerInvoke(machine, "disk_auto", {}) : DiskAuto()).catch(() => null);
      if (!gone) setStatus(said as AutoCleanupStatus | null);
    };
    setStatus(null);
    void read();
    const off = machine
      ? EventsOn(`peer-evt-${machine}`, (event: { name?: string } | null) => {
          if (event?.name === AUTO_CLEANUP_CHANGED) void read();
        })
      : EventsOn(AUTO_CLEANUP_CHANGED, () => void read());
    return () => {
      gone = true;
      off();
    };
    // Another interval moves the next one, too.
  }, [machine, settings?.on, settings?.every]);

  const change = useCallback(
    async (patch: Partial<AutoCleanup>) => {
      if (!settings) return;
      const update = machine ? updateHost : updateOwn;
      try {
        await update({ autoCleanup: { ...settings, ...patch } });
      } catch (err) {
        toast.error(`Couldn't change automatic cleanup: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [machine, settings, updateHost, updateOwn],
  );

  return { settings, status, change };
}
