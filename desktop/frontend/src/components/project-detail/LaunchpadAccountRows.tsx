import type { AccountTool } from "../../accountTools";
import { useCodexAccountsOn } from "../../hooks/useCodexAccountsOf";
import { useMenuAccountUsage } from "../../hooks/useMenuAccountUsage";
import { AccountMenuRow } from "../AccountMenuRow";

export interface LaunchpadAccount {
  id: string;
  label: string;
  signedIn: boolean;
  // Signed out, and picking it signs it in first.
  signsIn: boolean;
  sameAsName?: string;
}

export interface LaunchpadAccountRowsProps {
  tool: AccountTool;
  // The paired machine the accounts are on; null for this computer.
  host: string | null;
  accounts: LaunchpadAccount[];
  // The account the project's new sessions use, and the one this one starts on.
  own: string;
  current: string;
  nearAt?: number;
  onPick: (id: string) => void;
  onClose: () => void;
}

/** The accounts a session about to start can run on, each with its usage. */
export function LaunchpadAccountRows({
  tool,
  host,
  accounts,
  own,
  current,
  nearAt,
  onPick,
  onClose,
}: LaunchpadAccountRowsProps) {
  // Reading Codex's logins can start Codex, so it waits for this list.
  useCodexAccountsOn(host, tool === "codex");
  const { usageOf, reserve } = useMenuAccountUsage(host, tool, nearAt);
  return (
    <>
      <div className="px-3 pb-1 pt-1 text-[10px] text-[var(--text-muted)]">Start this session on</div>
      {accounts.map(({ id, ...account }) => (
        <AccountMenuRow
          key={id}
          tool={tool}
          {...account}
          usage={usageOf(id)}
          reserve={reserve}
          current={id === current}
          currentTag={id === own ? "this project" : "this session"}
          disabled={!account.signedIn && !account.signsIn && id !== current}
          onClick={() => {
            onClose();
            if (id !== current) onPick(id);
          }}
        />
      ))}
    </>
  );
}
