import { useEffect, useState } from "react";
import { toast } from "../notifications/toast";
import { MAIN_LOGIN, accountLabel } from "../claudePoolText";
import { useAccountUsage } from "../hooks/useAccountUsage";
import { rowProps } from "../settings-registry";
import type { ClaudeAccount } from "../types";
import { AccountDetail } from "./AccountDetail";
import { AccountListRow } from "./AccountListRow";
import { AccountRowMenu } from "./AccountRowMenu";
import { ClaudeAccountsSetupGuide } from "./ClaudeAccountsSetupGuide";
import { AddAccountModal } from "./AddAccountModal";
import { AccountLoginModal } from "./AccountLoginModal";
import { ClaudeOrgAskRow } from "./ClaudeOrgAskRow";
import { ClaudeOtherMachinesNote } from "./ClaudeOtherMachinesNote";
import { SameLoginNotice } from "./SameLoginNotice";
import { ClaudeSwitchingControls } from "./ClaudeSwitchingControls";
import { ClaudeTurnOrder, type ClaudeAccountSummary } from "./ClaudeTurnOrder";
import { PlusIcon } from "./icons";
import { SettingsRow } from "./SettingsRow";
import { SettingsSection } from "./SettingsSection";
import { ShellProfileNote } from "./ShellProfileNote";
import { BTN_SECONDARY, BTN_SECONDARY_SM, BTN_SIGN_IN } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useRowReach } from "./settings/settingsTarget";
import type { ClaudeAccountsSource } from "./settings/useClaudeAccountsSource";
import { sameLoginOf, sharedLogins } from "../store/accounts";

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

  const switching = pool && (accounts.length > 0 || pool.enabled) ? pool : null;
  const configDirSet = pool?.unavailable === "profile" || pool?.unavailable === "ambient";
  const logins = [MAIN_LOGIN, ...accounts.map((a) => a.id)];

  const poolAccount = (id: string) => pool?.accounts.find((a) => a.id === id);
  const extraAccount = (id: string) => accounts.find((a) => a.id === id);
  const signedInOf = (id: string) => poolAccount(id)?.signedIn ?? statuses[id]?.signedIn ?? false;

  const nameOf = (id: string) => accountLabel(id, pool, accounts);
  const sameAsName = (id: string) => {
    const other = sameLoginOf(id, statuses);
    return other && nameOf(other);
  };

  const detailFor = (id: string, sharedWith?: string) => (
    <AccountDetail
      signedIn={signedInOf(id)}
      email={poolAccount(id)?.email || statuses[id]?.email}
      projects={usage[id]}
      sameAsName={sharedWith}
    />
  );

  const summary = (id: string): ClaudeAccountSummary => ({
    label: nameOf(id),
    signedIn: signedInOf(id),
    planLabel: poolAccount(id)?.planLabel,
    detail: detailFor(id),
  });

  const accountProps = (id: string) => {
    const extra = extraAccount(id);
    const sameAs = statuses[id]?.sameAs;
    return {
      ...summary(id),
      detail: detailFor(id, sameAs && nameOf(sameAs)),
      usage: signedInOf(id) ? usageOf(id) : null,
      rename:
        extra && renaming === id
          ? {
              onCommit: (label: string) => {
                setRenaming(null);
                source.rename(id, label).catch((err) => toast.error(`Failed to rename account: ${err}`));
              },
              onCancel: () => setRenaming(null),
            }
          : undefined,
      menu: extra ? (
        <AccountRowMenu
          account={extra}
          onRename={() => setRenaming(id)}
          onRemove={() => setConfirmDelete(extra)}
        />
      ) : undefined,
    };
  };

  const signInButton = (id: string) => {
    const again = signedInOf(id);
    const account = id === MAIN_LOGIN ? { id, label: nameOf(id) } : extraAccount(id);
    const replacesLogin = id === MAIN_LOGIN || (again && !sameAsName(id));
    if (!account || (replacesLogin && !source.replacesLogins)) return null;
    return (
      <button
        type="button"
        className={again ? BTN_SECONDARY_SM : BTN_SIGN_IN}
        aria-label={again ? `Sign in again to ${account.label}` : undefined}
        onClick={() => setLoginAccount(account)}
      >
        {again ? "Sign in again" : "Sign in"}
      </button>
    );
  };

  return (
    <>
      <SettingsSection title="Claude">
        <ClaudeAccountsSetupGuide accounts={accounts} statuses={statuses} usage={usage} pool={pool} />
        <SettingsRow {...rowProps("ai.accounts")}>{null}</SettingsRow>
        {sharedLogins(logins, statuses).map((ids) => (
          <SameLoginNotice key={ids[0]} tool="claude" names={ids.map(nameOf)} />
        ))}
        <div>
          {logins.map((id) => (
            <AccountListRow
              key={id}
              {...accountProps(id)}
              chips={[]}
              actions={signInButton(id)}
            />
          ))}
        </div>
        {!source.host && <ClaudeOtherMachinesNote />}
        <SettingsRow
          label="Add account"
          description="Another Claude login, like Work or Personal, for some projects or for switching near a limit"
        >
          <button onClick={() => setAdding(true)} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
            <PlusIcon />
            Add…
          </button>
        </SettingsRow>
        {accounts.length > 0 && (!source.host || source.askOrg !== undefined) && shows("ai.askOrgAccount") && (
          <ClaudeOrgAskRow refresh={refresh} />
        )}
        {switching && shows("ai.accountSwitching") && (
          <>
            <ClaudeSwitchingControls pool={switching} source={source} busy={busy} run={run} />
            <ClaudeTurnOrder
              pool={switching}
              source={source}
              busy={busy}
              run={run}
              account={summary}
              signInButton={(id) => (signedInOf(id) ? null : signInButton(id))}
            />
          </>
        )}
      </SettingsSection>
      {configDirSet && (
        <ShellProfileNote>
          Remove a manually set <code className="text-[var(--text-secondary)]">CLAUDE_CONFIG_DIR</code> from your shell
          profile. Login shells re-source it and override project accounts.
        </ShellProfileNote>
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Remove account"
        variant="destructive"
        confirmLabel="Remove"
        body={
          <>
            Remove <span className="font-medium text-[var(--text-primary)]">{confirmDelete?.label}</span>? It will be
            signed out and its sign-in data deleted.{" "}
            {confirmDelete && (usage[confirmDelete.id]?.length ?? 0) > 0 ? (
              <>
                Used by{" "}
                <span className="font-medium text-[var(--text-primary)]">{usage[confirmDelete.id].join(", ")}</span>.
                Projects that always use it will use your main Claude login instead. Projects with a list of accounts
                keep the others.
              </>
            ) : (
              <>Projects assigned to it will use your main Claude login instead.</>
            )}
          </>
        }
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            source
              .remove(confirmDelete.id)
              .then(refresh)
              .catch((err) => toast.error(`Failed to remove account: ${err}`));
          }
          setConfirmDelete(null);
        }}
      />

      {adding && (
        <AddAccountModal
          tool="claude"
          takenNames={["Main login", ...accounts.map((a) => a.label)]}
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
        <AccountLoginModal
          tool="claude"
          account={loginAccount}
          startLogin={source.startLogin}
          status={{
            signedIn: signedInOf(loginAccount.id),
            email: poolAccount(loginAccount.id)?.email || statuses[loginAccount.id]?.email || "",
            planLabel: poolAccount(loginAccount.id)?.planLabel ?? "",
            sameAsName: sameAsName(loginAccount.id),
          }}
          refresh={refresh}
          onClose={() => setLoginAccount(null)}
        />
      )}
    </>
  );
}
