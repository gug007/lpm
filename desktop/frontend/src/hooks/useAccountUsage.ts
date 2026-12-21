import { useCallback } from "react";
import type { AccountTool } from "../accountTools";
import { usageSidebarWindow } from "../components/usageSidebarSettings";
import { accountUsage, type AccountUsage } from "../sidebarUsage";
import { useSettingsStore } from "../store/settings";
import { useAgentLimits } from "./useAgentLimits";
import { useNow } from "./useNow";

/** Reads an account's usage as the sidebar shows it, leading with the window
 *  chosen there. `host` is the paired machine the accounts are on. */
export function useAccountUsage(
  host: string | null,
  provider: AccountTool,
): (accountId: string) => AccountUsage | null {
  const { limits } = useAgentLimits(host);
  const now = useNow(true, 60_000);
  const choice = useSettingsStore(usageSidebarWindow);
  return useCallback(
    (accountId) => accountUsage(limits, accountId, now, choice, provider),
    [limits, now, choice, provider],
  );
}
