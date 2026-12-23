import { useMemo } from "react";
import { claudeSelection } from "../claudeSelection";
import type { ClaudeAccountMenuItemsProps } from "../components/ClaudeAccountMenuItems";
import { prefixName } from "../peer/markers";
import { pickClaudeAccount } from "../store/claudeAccountPick";
import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import { useClaudePoolStore } from "../store/claudePool";
import type { ProjectInfo } from "../types";

export interface ClaudeAccountMenu {
  // None of the projects can change its account.
  empty: boolean;
  items: Omit<ClaudeAccountMenuItemsProps, "onClose">;
}

/** The Claude account menu of the projects named, all on the paired machine
 *  `machine` or, when null, on this one. */
export function useClaudeAccountMenu(
  selected: Set<string>,
  machine: string | null,
  projects: ProjectInfo[],
  onPicked?: () => void,
): ClaudeAccountMenu {
  const { names, ...shown } = useMemo(() => claudeSelection(selected, projects), [selected, projects]);
  return {
    empty: names.length === 0,
    items: {
      ...shown,
      projectName: machine ? prefixName(machine, "") : "",
      onPick: (choice) => {
        void pickClaudeAccount(names, choice);
        onPicked?.();
      },
      onChooseList: () => {
        useClaudePoolStore.getState().openListDialog(names);
        onPicked?.();
      },
      onManage: () => openClaudeAccountSettings(machine),
    },
  };
}
