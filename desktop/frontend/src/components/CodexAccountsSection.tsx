import { useState } from "react";
import { MAIN_LOGIN } from "../claudePoolText";
import { toast } from "../notifications/toast";
import { useAccountUsage } from "../hooks/useAccountUsage";
import { startCodexLogin, type MachineCodexAccounts } from "../peer/hostCodex";
import { rowProps } from "../settings-registry";
import { sameLoginOf, sharedLogins } from "../store/accounts";
import { codexAccountLabel, useCodexAccountsStore } from "../store/codexAccounts";
import type { CodexAccount } from "../types";
import { AccountDetail } from "./AccountDetail";
import { AccountListRow } from "./AccountListRow";
import { AccountLoginModal } from "./AccountLoginModal";
import { AccountRowMenu } from "./AccountRowMenu";
import { AddAccountModal } from "./AddAccountModal";
import { PlusIcon } from "./icons";
import { SameLoginNotice } from "./SameLoginNotice";
import { SettingsRow } from "./SettingsRow";
import { SettingsSection } from "./SettingsSection";
import { ShellProfileNote } from "./ShellProfileNote";
import { BTN_SECONDARY, BTN_SECONDARY_SM, BTN_SIGN_IN } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface CodexAccountsSectionProps {
  // The paired machine the accounts are on; null for this computer.
  host: string | null;
  machine: MachineCodexAccounts;
}

/** Settings › Accounts & usage › Codex: every Codex login on the machine
 *  Settings shows, adding, renaming or removing them. */
export function CodexAccountsSection({ host, machine }: CodexAccountsSectionProps) {
  const { accounts, statuses, usage } = machine;
  const { load, add, rename, remove } = useCodexAccountsStore();
  const usageOf = useAccountUsage(host, "codex");
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CodexAccount | null>(null);
  const [replacing, setReplacing] = useState<CodexAccount | null>(null);
  const [signingIn, setSigningIn] = useState<CodexAccount | null>(null);

  const logins = [MAIN_LOGIN, ...accounts.map((a) => a.id)];
  const nameOf = (id: string) => codexAccountLabel(id, accounts);
  const signedIn = (id: string) => statuses[id]?.signedIn ?? false;

  const row = (id: string) => {
    const again = signedIn(id);
    const account = accounts.find((a) => a.id === id);
    const target = { id, label: nameOf(id) };
    const sameAs = statuses[id]?.sameAs;
    return (
      <AccountListRow
        key={id}
        label={target.label}
        signedIn={again}
        planLabel={statuses[id]?.plan}
        detail={
          <AccountDetail
            signedIn={again}
            email={statuses[id]?.email}
            projects={usage[id]}
            sameAsName={sameAs && nameOf(sameAs)}
          />
        }
        usage={again ? usageOf(id) : null}
        chips={[]}
        rename={
          account && renaming === id
            ? {
                onCommit: (label) => {
                  setRenaming(null);
                  rename(host, id, label).catch((err) => toast.error(`Failed to rename account: ${err}`));
                },
                onCancel: () => setRenaming(null),
              }
            : undefined
        }
        actions={
          <button
            type="button"
            className={again ? BTN_SECONDARY_SM : BTN_SIGN_IN}
            aria-label={again ? `Sign in again to ${target.label}` : undefined}
            onClick={() => (again ? setReplacing : setSigningIn)(target)}
          >
            {again ? "Sign in again" : "Sign in"}
          </button>
        }
        menu={
          account && (
            <AccountRowMenu
              account={account}
              onRename={() => setRenaming(id)}
              onRemove={() => setRemoving(account)}
            />
          )
        }
      />
    );
  };

  const usedBy = removing ? (usage[removing.id] ?? []) : [];

  return (
    <>
      <SettingsSection title="Codex">
        <SettingsRow {...rowProps("ai.codexAccounts")}>{null}</SettingsRow>
        {sharedLogins(logins, statuses).map((ids) => (
          <SameLoginNotice key={ids[0]} tool="codex" names={ids.map(nameOf)} />
        ))}
        <div>{logins.map(row)}</div>
        <SettingsRow label="Add account" description="Another ChatGPT login, like Work or Personal, for some projects">
          <button onClick={() => setAdding(true)} className={`${BTN_SECONDARY} flex items-center gap-1.5`}>
            <PlusIcon />
            Add…
          </button>
        </SettingsRow>
      </SettingsSection>
      {machine.profileHome && (
        <ShellProfileNote>
          Remove <code className="text-[var(--text-secondary)]">CODEX_HOME</code> from your shell profile. Login shells
          read it again and use that folder whichever account a project is set to.
        </ShellProfileNote>
      )}

      <ConfirmDialog
        open={replacing !== null}
        title="Sign in again"
        confirmLabel="Sign in again"
        body={
          <>
            Codex signs <span className="font-medium text-[var(--text-primary)]">{replacing?.label}</span> out
            {replacing && statuses[replacing.id]?.email ? ` of ${statuses[replacing.id].email}` : ""} before the new
            sign-in starts. If you stop halfway, it stays signed out.
          </>
        }
        onCancel={() => setReplacing(null)}
        onConfirm={() => {
          setSigningIn(replacing);
          setReplacing(null);
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        title="Remove account"
        variant="destructive"
        confirmLabel="Remove"
        body={
          <>
            Remove <span className="font-medium text-[var(--text-primary)]">{removing?.label}</span>? It will be signed
            out, and the Codex conversations started with it deleted from {host ? "that computer" : "this computer"}.{" "}
            {usedBy.length > 0 ? (
              <>
                Used by <span className="font-medium text-[var(--text-primary)]">{usedBy.join(", ")}</span>, which will
                use your main Codex login instead.
              </>
            ) : (
              <>Projects assigned to it will use your main Codex login instead.</>
            )}
          </>
        }
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) {
            remove(host, removing.id).catch((err) => toast.error(`Failed to remove account: ${err}`));
          }
          setRemoving(null);
        }}
      />

      {adding && (
        <AddAccountModal
          tool="codex"
          takenNames={logins.map(nameOf)}
          onClose={() => setAdding(false)}
          onAdd={async (label) => {
            try {
              const account = await add(host, label);
              setAdding(false);
              setSigningIn(account);
            } catch (err) {
              toast.error(`Failed to add account: ${err}`);
            }
          }}
        />
      )}

      {signingIn && (
        <AccountLoginModal
          tool="codex"
          account={signingIn}
          startLogin={(id) => startCodexLogin(host, id)}
          status={codexLoginStatus(signingIn.id, machine)}
          refresh={() => load(host)}
          onClose={() => setSigningIn(null)}
        />
      )}
    </>
  );
}

function codexLoginStatus(id: string, { accounts, statuses }: MachineCodexAccounts) {
  const same = sameLoginOf(id, statuses);
  return {
    signedIn: statuses[id]?.signedIn ?? false,
    email: statuses[id]?.email ?? "",
    planLabel: statuses[id]?.plan ?? "",
    sameAsName: same && codexAccountLabel(same, accounts),
  };
}
