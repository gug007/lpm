import { useState } from "react";
import { switchToBase as switchAndPull } from "../switchToBase";

interface SwitchToBaseOptions {
  projectPath: string;
  base: string;
  onSwitched: () => void;
  onBusyChange?: (busy: boolean) => void;
}

/** "Switch to main and pull", once a pull request is open. A wait to merge it
 *  goes on from the base branch, which the confirmation says. */
export function useSwitchToBase({ projectPath, base, onSwitched, onBusyChange }: SwitchToBaseOptions) {
  const [switching, setSwitching] = useState(false);

  const switchToBase = async () => {
    if (switching || !base) return;
    setSwitching(true);
    onBusyChange?.(true);
    const switched = await switchAndPull(projectPath, base);
    setSwitching(false);
    onBusyChange?.(false);
    if (switched) onSwitched();
  };

  return { switching, switchToBase };
}
