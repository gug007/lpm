import { useAgentLimits } from "../hooks/useAgentLimits";
import { useCodexAccountsOf } from "../hooks/useCodexAccountsOf";
import { peerSlugOf } from "../peer/markers";
import { codexAccountLabel } from "../store/codexAccounts";
import { CodexAccountMenuList } from "./CodexAccountMenuList";
import { CornerUpLeftIcon, SettingsIcon, UserIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";

interface CodexAccountSubmenuProps {
  // The project, whose machine's accounts are the ones offered.
  projectName: string;
  // The project's own account: undefined when it sets none, "" for the main login.
  own?: string;
  // A copy can follow its parent's account instead of one of its own.
  isCopy: boolean;
  // The parent's own account, named on the "Same as parent" row.
  parent?: string;
  onPick: (account: string | null) => void;
  onManage: () => void;
  onClose: () => void;
}

/** "Codex account ▸": which login new Codex sessions in this project use, with
 *  each account's usage beside it. Shown once there is a second account. */
export function CodexAccountSubmenu({
  projectName,
  own,
  isCopy,
  parent,
  onPick,
  onManage,
  onClose,
}: CodexAccountSubmenuProps) {
  const machine = useCodexAccountsOf(projectName);
  // Read before the submenu opens, so its rows are complete when it does.
  useAgentLimits(peerSlugOf(projectName));
  if (!machine || machine.accounts.length === 0) return null;

  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const pick = (account: string | null) => then(() => onPick(account))();

  return (
    <ContextMenuSubmenu label="Codex account" icon={<UserIcon />}>
      <div className="w-64">
        {isCopy && (
          <>
            <ContextMenuItem
              label="Same as parent"
              selected={own === undefined}
              icon={<CornerUpLeftIcon />}
              trailing={<span className="text-[10px]">{codexAccountLabel(parent ?? "", machine.accounts)}</span>}
              onClick={() => pick(null)}
            />
            <ContextMenuSeparator />
          </>
        )}
        <CodexAccountMenuList
          host={peerSlugOf(projectName)}
          machine={machine}
          picked={own ?? (isCopy ? undefined : "")}
          onPick={pick}
          onClose={onClose}
        />
        <ContextMenuSeparator />
        <ContextMenuItem label="Manage accounts…" icon={<SettingsIcon />} onClick={then(onManage)} />
      </div>
    </ContextMenuSubmenu>
  );
}
