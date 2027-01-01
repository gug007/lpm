import { useCallback, useEffect, useState } from "react";
import { toast } from "../notifications/toast";
import { MAIN_LOGIN, MAIN_LOGIN_NAME, accountLabel } from "../claudePoolText";
import { useAccountUsage } from "../hooks/useAccountUsage";
import { rowProps } from "../settings-registry";
import type { ClaudeAccount } from "../types";
import { AccountDetail } from "./AccountDetail";
import { AccountListRow } from "./AccountListRow";
import { AccountRowMenu } from "./AccountRowMenu";
import { ClaudeAccountsSetupGuide } from "./ClaudeAccountsSetupGuide";
import { AddAccountModal } from "./AddAccountModal";
import { ClaudeAccountProjects } from "./ClaudeAccountProjects";
import { ClaudeAccountSignIn } from "./ClaudeAccountSignIn";
import { ClaudeOrgAskRow } from "./ClaudeOrgAskRow";
import { ClaudeOtherMachinesNote } from "./ClaudeOtherMachinesNote";
import { RemoveClaudeAccountDialog } from "./RemoveClaudeAccountDialog";
import { SameLoginNotice } from "./SameLoginNotice";
import { ClaudeSwitchingControls } from "./ClaudeSwitchingControls";
import { ClaudeTurnOrder, type ClaudeAccountRowProps } from "./ClaudeTurnOrder";
import { PlusIcon } from "./icons";
import { mainLoginRow } from "./mainLoginRow";
import { SettingsRow } from "./SettingsRow";
import { SettingsSection } from "./SettingsSection";
import { ShellProfileNote } from "./ShellProfileNote";
import { BTN_SECONDARY, BTN_SIGN_IN } from "./ui/buttons";
import { useRowReach } from "./settings/settingsTarget";
import type { ClaudeAccountsSource } from "./settings/useClaudeAccountsSource";
import { sameLoginOf, sharedLogins } from "../store/accounts";

const TURNS = "New sessions take turns from the top. Drag to change the order, turn one off to leave it out";

/** Settings › Accounts & usage › Claude: every account lpm knows on the machine
 *  Settings shows, adding, renaming or removing them, and whether and in what
 *  order new sessions take turns across them. */
export function ClaudeAccountsSection({ source }: { source: ClaudeAccountsSource }) {
  const shows = useRowReach();
  const { accounts, statuses, usage, pool } = source;
  const usageOf = useAccountUsage(source.host, "claude");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ClaudeAccount | null>(null);
  const [loginAccount, setLoginAccount] = useState<ClaudeAccount | null>(null);

  const { refresh } = source;
  useEffect(() => {
    void refresh();
  }, [refresh, accounts]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      // The store already reported it.
    } finally {
      setBusy(false);
    }
  };

  const switching = pool && (accounts.length > 0 || pool.enabled) && shows("ai.accountSwitching") ? pool : null;
  const takingTurns = switching?.enabled ? switching : null;
  const configDirSet = pool?.unavailable === "profile" || pool?.unavailable === "ambient";
  const logins = [MAIN_LOGIN, ...accounts.map((a) => a.id)];

  const poolAccount = (id: string) => pool?.accounts.find((a) => a.id === id);
  const extraAccount = (id: string) => accounts.find((a) => a.id === id);
  const signedInOf = (id: string) => poolAccount(id)?.signedIn ?? statuses[id]?.signedIn ?? false;

  const nameOf = useCallback((id: string) => accountLabel(id, pool, accounts), [pool, accounts]);
  const sameAsName = (id: string) => {
    const other = sameLoginOf(id, statuses);
    return other && nameOf(other);
  };

  const detailFor = (id: string, sharedWith?: string) => (
    <AccountDetail
      signedIn={signedInOf(id)}
      email={poolAccount(id)?.email || statuses[id]?.email}
      projects={id !== MAIN_LOGIN && <ClaudeAccountProjects id={id} host={source.host} nameOf={nameOf} />}
      sameAsName={sharedWith}
    />
  );

  // Signing in again replaces a login, which an older computer can't be asked to do.
  const canSignIn = (id: string) => {
    const replacesLogin = id === MAIN_LOGIN || (signedInOf(id) && !sameAsName(id));
    return source.replacesLogins || !replacesLogin;
  };
  const signIn = (id: string) => setLoginAccount({ id, label: nameOf(id) });

  const accountProps = (id: string): ClaudeAccountRowProps => {
    const extra = extraAccount(id);
    const sameAs = statuses[id]?.sameAs;
    const { canRename, chips, naming } = mainLoginRow(id, pool?.mainLabel);
    const again = signedInOf(id) && canSignIn(id);
    return {
      label: nameOf(id),
      signedIn: signedInOf(id),
      planLabel: poolAccount(id)?.planLabel,
      chips,
      detail: detailFor(id, sameAs && nameOf(sameAs)),
      usage: signedInOf(id) ? usageOf(id) : null,
      rename:
        renaming === id
          ? {
              ...naming,
              onCommit: (label: string) => {
                setRenaming(null);
                if (id === MAIN_LOGIN) void run(() => source.updatePool({ mainLabel: label }));
                else source.rename(id, label).catch((err) => toast.error(`Failed to rename account: ${err}`));
              },
              onCancel: () => setRenaming(null),
            }
          : undefined,
      menu: again || canRename ? (
        <AccountRowMenu
          account={{ id, label: nameOf(id) }}
          onSignInAgain={again ? () => signIn(id) : undefined}
          onRename={canRename ? () => setRenaming(id) : undefined}
          onRemove={extra && (() => setConfirmDelete(extra))}
        />
      ) : undefined,
    };
  };

  const signInButton = (id: string) =>
    !signedInOf(id) && canSignIn(id) ? (
      <button type="button" className={BTN_SIGN_IN} onClick={() => signIn(id)}>
        Sign in
      </button>
    ) : null;

  return (
    <>
      <SettingsSection title="Claude">
        <ClaudeAccountsSetupGuide accounts={accounts} statuses={statuses} usage={usage} pool={pool} />
        <SettingsRow {...rowProps("ai.accounts")} {...(takingTurns && { description: TURNS })}>
          {null}
        </SettingsRow>
        {sharedLogins(logins, statuses).map((ids) => (
          <SameLoginNotice key={ids[0]} tool="claude" names={ids.map(nameOf)} />
        ))}
        {takingTurns ? (
          <ClaudeTurnOrder
            pool={takingTurns}
            source={source}
            busy={busy}
            run={run}
            account={accountProps}
            signInButton={signInButton}
          />
        ) : (
          <div>
            {logins.map((id) => (
              <AccountListRow key={id} {...accountProps(id)} actions={signInButton(id)} />
            ))}
          </div>
        )}
        {!source.host && <ClaudeOtherMachinesNote />}
        <SettingsRow {...rowProps("ai.addClaudeAccount")}>
          <button onClick={() => setAdding(true)} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
            <PlusIcon />
            Add…
          </button>
        </SettingsRow>
        {accounts.length > 0 && (!source.host || source.askOrg !== undefined) && shows("ai.askOrgAccount") && (
          <ClaudeOrgAskRow refresh={refresh} />
        )}
        {switching && <ClaudeSwitchingControls pool={switching} source={source} busy={busy} run={run} />}
      </SettingsSection>
      {configDirSet && (
        <ShellProfileNote>
          Remove a manually set <code className="text-[var(--text-secondary)]">CLAUDE_CONFIG_DIR</code> from your shell
          profile. Login shells re-source it and override project accounts.
        </ShellProfileNote>
      )}

      {confirmDelete && (
        <RemoveClaudeAccountDialog
          account={confirmDelete}
          host={source.host}
          nameOf={nameOf}
          conversations={source.conversations}
          onCancel={() => setConfirmDelete(null)}
          onRemove={(keepConversations) => {
            source
              .remove(confirmDelete.id, keepConversations)
              .then(refresh)
              .catch((err) => toast.error(`Failed to remove account: ${err}`));
            setConfirmDelete(null);
          }}
        />
      )}

      {adding && (
        <AddAccountModal
          tool="claude"
          takenNames={[MAIN_LOGIN_NAME, ...logins.map(nameOf)]}
          onClose={() => setAdding(false)}
          onAdd={async (label) => {
            try {
              const account = await source.add(label);
              setAdding(false);
              setLoginAccount(account);
            } catch (err) {
              toast.error(`Failed to add account: ${err}`);
            }
          }}
        />
      )}

      {loginAccount && (
        <ClaudeAccountSignIn source={source} account={loginAccount} onClose={() => setLoginAccount(null)} />
      )}
    </>
  );
}
