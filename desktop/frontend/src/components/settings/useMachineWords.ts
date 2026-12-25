import { useContext, useMemo } from "react";
import { machineNames, type MachineNames } from "../../settingsMachine";
import { SettingsTargetContext } from "./settingsTarget";

// How copy names the machine the Settings view configures. Outside Settings it
// is this one.
export function useMachineWords(): MachineNames {
  const machine = useContext(SettingsTargetContext)?.machine;
  return useMemo(() => machineNames(machine), [machine]);
}
