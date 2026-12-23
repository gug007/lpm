import { useCallback } from "react";
import { okToUseAccount } from "../store/orgAccountQuestion";

type Switch = (terminalId: string, account: string, label?: string) => Promise<void>;

// Moves a tab to the account picked for it, asking first about one an
// organization may pay for.
export function useAskedAccountSwitch(projectName: string, move: Switch): Switch {
  return useCallback(
    async (terminalId, account, label) => {
      if (await okToUseAccount([projectName], account, "tab")) await move(terminalId, account, label);
    },
    [projectName, move],
  );
}
