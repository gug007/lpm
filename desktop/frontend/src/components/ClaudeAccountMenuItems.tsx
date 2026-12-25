import { MAIN_LOGIN, accountLabel } from "../claudePoolText";
import { useKnownClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useMenuAccountUsage } from "../hooks/useMenuAccountUsage";
import { peerSlugOf } from "../peer/markers";
import { MAIN_POOL, poolForProjectKey } from "../store/claudePool";
import type { ClaudeAccountChoice } from "../types";
import { AccountMenuRow } from "./AccountMenuRow";
import { CornerUpLeftIcon, RefreshIcon, SettingsIcon, UserIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";

export interface ClaudeAccountMenuItemsProps {
  // The project, whose machine's accounts are the ones offered.
  projectName: string;
  // The project's own choice; null for several projects that differ.
  own: ClaudeAccountChoice | null;
  // A copy can follow its parent's choice instead of holding one of its own.
  isCopy: boolean;
  // The parent's choice, named on the "Same as parent" row; null when several
  // copies have parents that differ.
  parent?: ClaudeAccountChoice | null;
  // A last word on what a choice here leaves alone.
  note?: string;
  onPick: (choice: ClaudeAccountChoice) => void;
  // Opens the dialog for an ordered list of accounts.
  onChooseList: () => void;
  onManage: () => void;
  onClose: () => void;
}

/** Which login new Claude sessions in a project, or several, use — the main
 *  accounts from Settings, one account always, or their own list — with each
 *  account's usage beside it, as the sidebar shows it. */
export function ClaudeAccountMenuItems({
  projectName,
  own,
  isCopy,
  parent,
  note,
  onPick,
  onChooseList,
  onManage,
  onClose,
}: ClaudeAccountMenuItemsProps) {
  const machine = useKnownClaudeAccountsOf(projectName);
  const { usageOf, reserve } = useMenuAccountUsage(peerSlugOf(projectName), "claude", machine?.pool?.switchAt);
  if (!machine || machine.accounts.length === 0) return null;
  const { accounts, statuses, pool } = machine;

  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const label = (id: string) => accountLabel(id, pool, accounts);
  const sameAsName = (id: string) => {
    const other = statuses[id]?.sameAs;
    return other && label(other);
  };
  const parentText = (() => {
    if (!parent) return "";
    if (parent.kind === "pin") return label(parent.id || MAIN_LOGIN);
    return parent.kind === "list" ? parent.ids.map(label).join(", ") : "Main accounts";
  })();
  const mainNow = (() => {
    if (!pool?.active) return "Main login";
    const current = poolForProjectKey(pool, MAIN_POOL)?.current;
    const name = current ? label(current) : "Main login";
    return pool.paused ? `Paused · ${name}` : name;
  })();
  const list = own?.kind === "list" ? own.ids : [];
  const pinned = own?.kind === "pin" ? own.id : null;
  // A pin whose account is gone starts sessions on the main login.
  const pinnedToRemoved = !!pinned && !accounts.some((a) => a.id === pinned);

  return (
    <div className="w-64">
      {isCopy && (
        <>
          <ContextMenuItem
            label="Same as parent"
            selected={own?.kind === "parent"}
            icon={<CornerUpLeftIcon />}
            trailing={<span className="text-[10px]">{parentText}</span>}
            onClick={then(() => onPick({ kind: "parent" }))}
          />
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem
        label="Main accounts"
        selected={own?.kind === "main"}
        icon={<RefreshIcon />}
        trailing={<span className="text-[10px]">{mainNow}</span>}
        onClick={then(() => onPick({ kind: "main" }))}
      />
      <ContextMenuSeparator />
      <div className="px-3 pb-0.5 pt-1 text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
        Always use one account
      </div>
      <AccountMenuRow
        tool="claude"
        label="Main login only"
        signedIn={statuses[MAIN_LOGIN]?.signedIn !== false}
        usage={usageOf(MAIN_LOGIN)}
        reserve={reserve}
        current={pinned === ""}
        currentTag="in use"
        onClick={then(() => onPick({ kind: "pin", id: "" }))}
      />
      {accounts.map((a) => (
        <AccountMenuRow
          tool="claude"
          key={a.id}
          label={a.label}
          signedIn={statuses[a.id]?.signedIn !== false}
          usage={usageOf(a.id)}
          reserve={reserve}
          current={pinned === a.id}
          currentTag="in use"
          sameAsName={sameAsName(a.id)}
          onClick={then(() => onPick({ kind: "pin", id: a.id }))}
        />
      ))}
      {pinnedToRemoved && (
        <AccountMenuRow
          tool="claude"
          label="Removed account"
          signedIn={statuses[MAIN_LOGIN]?.signedIn !== false}
          usage={usageOf(MAIN_LOGIN)}
          reserve={reserve}
          current
          currentTag="uses main login"
          onClick={onClose}
        />
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        label="Choose accounts…"
        selected={list.length > 0}
        icon={<UserIcon />}
        trailing={
          list.length > 0 && <span className="max-w-24 truncate text-[10px]">{list.map(label).join(", ")}</span>
        }
        onClick={then(onChooseList)}
      />
      <ContextMenuSeparator />
      <ContextMenuItem label="Manage accounts…" icon={<SettingsIcon />} onClick={then(onManage)} />
      {note && <div className="px-3 pb-1 pt-0.5 text-[10px] text-[var(--text-muted)]">{note}</div>}
    </div>
  );
}
