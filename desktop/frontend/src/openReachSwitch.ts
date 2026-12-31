import { revealSettingsRow } from "./components/settings/revealSettingsRow";
import { useAppStore } from "./store/app";

/** Settings › Mobile devices at Keep awake while reachable, on this machine or a
 *  connected one. */
export function openReachSwitch(slug: string | null): void {
  const { openMachineSettings, openSettingsTab, setSettingsTab } = useAppStore.getState();
  if (slug) {
    openMachineSettings(slug);
    setSettingsTab("mobile");
  } else openSettingsTab("mobile");
  revealSettingsRow("mobile.keepAwake");
}
