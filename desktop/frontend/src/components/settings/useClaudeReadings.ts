import { useCallback } from "react";
import { setClaudeLimitsEnabled } from "../../claudeLimits";
import { toast } from "../../notifications/toast";
import type { Settings } from "../../store/settings";
import { useMachineClaudeStore } from "../../store/machineClaude";
import { useSettingsTarget } from "./settingsTarget";

type Toggle = (enabled: boolean) => Promise<void>;

// Turns Read Claude usage on or off for the machine Settings shows.
export function useClaudeReadings(): Toggle {
  const { machine, update } = useSettingsTarget();
  return useClaudeReadingsOn(machine.kind === "peer" ? machine.slug : null, update);
}

// The same for this machine (null) or the paired one `host`, saved through
// `update` when the caller keeps its own copy of the settings. A machine's
// switching pool is read again after, since the readings pause or resume it;
// this machine's store does that on its own when the setting changes.
export function useClaudeReadingsOn(
  host: string | null,
  update?: (patch: Partial<Settings>) => Promise<void>,
): Toggle {
  const reload = useMachineClaudeStore((s) => s.load);

  return useCallback(
    async (enabled: boolean) => {
      try {
        await setClaudeLimitsEnabled(enabled, host, update);
      } catch (err) {
        toast.error(String(err));
      }
      if (host) await reload(host).catch(() => {});
    },
    [host, update, reload],
  );
}
