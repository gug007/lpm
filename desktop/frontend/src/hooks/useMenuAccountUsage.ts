import { useCallback, useState } from "react";
import type { AccountTool } from "../accountTools";
import { usageSidebarWindow } from "../components/usageSidebarSettings";
import { accountUsage, type AccountUsage } from "../sidebarUsage";
import { useSettingsStore } from "../store/settings";
import { currentLimits, useAgentLimits } from "./useAgentLimits";
import { useNow } from "./useNow";

export interface MenuAccountUsage {
  usageOf: (accountId: string) => AccountUsage | null;
  // The readings weren't here yet when the menu opened: its rows keep room for
  // what may still arrive.
  reserve: boolean;
}

/** Each account's usage for a menu that picks one. Rows must not move under the
 *  pointer, so readings already here stay as they were when the menu opened.
 *  `nearAt` is the share of a limit that account switching calls close to it. */
export function useMenuAccountUsage(host: string | null, provider: AccountTool, nearAt?: number): MenuAccountUsage {
  const [opened] = useState(() => ({ host, limits: currentLimits(host), at: Date.now() }));
  const held = opened.host === host ? opened.limits : undefined;
  const live = useAgentLimits(host).limits;
  const ticking = useNow(!held, 60_000);
  const limits = held ?? live;
  const now = held ? opened.at : ticking;
  const choice = useSettingsStore(usageSidebarWindow);
  const usageOf = useCallback(
    (accountId: string) => accountUsage(limits, accountId, now, choice, provider, { asChosen: true, nearAt }),
    [limits, now, choice, provider, nearAt],
  );
  return { usageOf, reserve: !held };
}
