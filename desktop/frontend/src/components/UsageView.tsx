import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { useAgentLimits } from "../hooks/useAgentLimits";
import { useUsageMachine } from "../hooks/useUsageMachine";
import { useEditableHostSettings } from "../peer/useHostSettings";
import type { MachineClaudeAccounts } from "../peer/hostClaude";
import { useProjectClaudeAccounts } from "../hooks/useProjectClaudeAccounts";
import { useUsageProject } from "../hooks/useUsageProject";
import { useUsageReads } from "../hooks/useUsageReads";
import { useLimitReminders } from "../hooks/useLimitReminders";
import type { ProviderLimits } from "../hooks/useAgentLimits";
import { useNow } from "../hooks/useNow";
import { useTokensToday } from "../hooks/useTokensToday";
import { useSettingsStore } from "../store/settings";
import { useAccountsStore, type ClaudeAccountStatus } from "../store/accounts";
import { pickClaudeAccount } from "../store/claudeAccountPick";
import { MAIN_LOGIN, cardTitle } from "../claudePoolText";
import { tokensToday } from "../sidebarUsage";
import { providerMeta } from "./stats/limitsFormat";
import { CodexUsageCards } from "./CodexUsageCards";
import { UsageProviderCard } from "./UsageProviderCard";
import { UsageEmptyPanel } from "./UsageEmptyPanel";
import { UsageAccountWaiting } from "./UsageAccountWaiting";
import { UsageSkeleton } from "./UsageSkeleton";
import { UsageSidebarSection } from "./UsageSidebarSection";
import { UsageMachineMenu } from "./UsageMachineMenu";
import { MACHINE } from "../machineWords";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { UsageSameLoginCard } from "./UsageSameLoginCard";
import { UsageUseHere } from "./UsageUseHere";
import { ClaudeAccountSignIn } from "./ClaudeAccountSignIn";
import { useClaudeAccountsSource } from "./settings/useClaudeAccountsSource";
import { useClaudeReadingsOn } from "./settings/useClaudeReadings";
import type { ClaudeAccount } from "../types";

interface ClaudeCard {
  key: string;
  data: ProviderLimits;
  title: string;
  subtitle?: string;
  account: string;
}

const NO_CLAUDE: MachineClaudeAccounts = { accounts: [], statuses: {}, usage: {}, pool: null };

// The profiles signed in as the same account as `id`, which its card speaks for.
function alsoOn(id: string, titleOf: (id: string) => string, statuses: Record<string, ClaudeAccountStatus>): string[] {
  return Object.entries(statuses)
    .filter(([, s]) => s.sameAs === id)
    .map(([other]) => titleOf(other));
}

interface UsageViewProps {
  onClose?: () => void;
}

// One computer's plan usage at a time: accounts, their limits and the setting
// that collects them all belong to a computer.
export function UsageView({ onClose }: UsageViewProps) {
  const machine = useUsageMachine();
  const { host } = machine;
  const { limits: map, loading, error, refresh } = useAgentLimits(host);
  const localReminders = useLimitReminders();
  // Reminders fire on this Mac for its own windows.
  const reminders = host ? undefined : localReminders;
  const now = useNow(true, 30_000);
  const localEnabled = useSettingsStore((s) => s.claudeLimitsEnabled ?? false);
  const [hostSettings, updateHost] = useEditableHostSettings(host);
  const turnReadings = useClaudeReadingsOn(host, host ? updateHost : undefined);
  const { stats: todayStats } = useTokensToday(true, host);
  const claude = useClaudeAccountsSource(host);
  const { accounts, statuses, usage: pinned, pool } = claude ?? NO_CLAUDE;
  const mainLabel = pool?.mainLabel;
  const titleOf = useCallback(
    (id: string) => cardTitle("Claude", id, mainLabel, accounts),
    [accounts, mainLabel],
  );
  const hydrateAccounts = useAccountsStore((s) => s.hydrate);
  const [busy, setBusy] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [loginAccount, setLoginAccount] = useState<ClaudeAccount | null>(null);
  const reads = useUsageReads(map, refresh, host);
  const here = useUsageProject(host);
  const inUse = useProjectClaudeAccounts(here?.project.name ?? null, claude);

  // A machine too old to share its settings is taken as collecting usage once
  // a reading from it arrives.
  const enabled = host
    ? (hostSettings?.claudeLimitsEnabled ?? Object.values(map).some((v) => v.provider === "claude"))
    : localEnabled;

  const hydrate = () => (host ? claude?.refresh() : hydrateAccounts());

  useEffect(() => {
    if (!host) void hydrateAccounts();
  }, [host, hydrateAccounts]);

  const claudeCards = useMemo<ClaudeCard[]>(() => {
    if (!enabled) return [];
    return Object.entries(map)
      .filter(([, v]) => v.provider === "claude")
      .map(([key, data]) => {
        const id = data.accountId || MAIN_LOGIN;
        const also = alsoOn(id, titleOf, statuses);
        const withAlso = (text?: string) =>
          also.length ? [text, `also on ${also.join(", ")}`].filter(Boolean).join(" · ") : text;
        const email = statuses[id]?.email;
        const named = id !== MAIN_LOGIN && !!accounts.find((a) => a.id === id)?.label;
        return {
          key,
          data,
          title: titleOf(id),
          subtitle: withAlso(email || (named ? id : undefined)),
          account: id,
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
  }, [enabled, map, accounts, statuses, titleOf]);

  // An account the user added but has not run yet still gets a panel, so a
  // second account never looks like it went missing.
  const waitingAccounts = useMemo(() => {
    if (!enabled) return [];
    const reported = new Set(claudeCards.map((c) => c.data.accountId).filter(Boolean));
    return accounts.filter((a) => !reported.has(a.id));
  }, [enabled, claudeCards, accounts]);

  const spentToday = useMemo(() => tokensToday(todayStats), [todayStats]);

  const showClaudeEnable = claudeCards.length === 0 && !enabled;
  const showClaudeWaiting = claudeCards.length === 0 && waitingAccounts.length === 0 && enabled;
  const hasSnapshot = Object.keys(map).length > 0;

  // Only an added account signs in here; the main login is Claude Code's own.
  const signInAgain = (id: string) => {
    const account = accounts.find((a) => a.id === id);
    return account ? () => setLoginAccount(account) : undefined;
  };

  // A profile signed in as an earlier one's account, which that card speaks for.
  const sameLoginCard = (id: string, key: string, name: string) => {
    const sameAs = statuses[id]?.sameAs;
    if (!sameAs) return null;
    return (
      <UsageSameLoginCard
        key={key}
        tool="claude"
        name={name}
        email={statuses[id]?.email}
        sameAsName={titleOf(sameAs)}
        onSignIn={signInAgain(id)}
      />
    );
  };

  const use = (id: string) =>
    here && inUse && accounts.length > 0 && statuses[id]?.signedIn !== false ? (
      <UsageUseHere
        project={here.label}
        inUse={inUse.current === id}
        onUse={() =>
          void pickClaudeAccount([here.project.name], { kind: "pin", id: id === MAIN_LOGIN ? "" : id })
        }
      />
    ) : undefined;

  const setClaudeLimits = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await turnReadings(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-4 py-1">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">Usage</h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {machine.others.length > 0
              ? `Live plan usage on ${machine.name ?? MACHINE.thisMachine}`
              : "Live plan usage for your AI coding tools"}
          </p>
        </div>
        {machine.others.length > 0 && (
          <UsageMachineMenu host={host} name={machine.name} others={machine.others} onPick={machine.pick} />
        )}
        {enabled && (
          <button
            type="button"
            onClick={() => setConfirmDisable(true)}
            disabled={busy}
            className="flex h-8 items-center rounded-md border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-muted)] transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-50"
          >
            Turn off Claude usage
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            void hydrate();
            void reads.refresh();
          }}
          disabled={loading}
          aria-label="Refresh usage"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)] transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-50"
        >
          {loading ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close usage"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)] transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {reads.note && (
        <p role="status" className="mt-2 text-xs text-[var(--text-muted)]">
          {reads.note}
        </p>
      )}

      <div className="no-scrollbar mt-4 min-h-0 flex-1 overflow-y-auto">
        {error && (
          <div className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/8 px-4 py-3 text-sm text-[var(--accent-red-text)]">
            <span>Could not load usage limits: {error}</span>
            <button
              onClick={() => void refresh()}
              className="shrink-0 rounded font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
            >
              Try again
            </button>
          </div>
        )}

        {!error && loading && !hasSnapshot && <UsageSkeleton />}

        {(!loading || hasSnapshot) && (
          <div
            className="space-y-4 pb-2 transition-opacity duration-200"
            style={{ opacity: loading ? 0.6 : 1 }}
          >
            <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(360px,1fr))]">
              {claudeCards.map((c) =>
                sameLoginCard(c.account, c.key, c.title) ??
                (c.data.noLimits ? (
                  <UsageEmptyPanel key={c.key} dot={providerMeta("claude").dot} name={c.title} action={use(c.account)}>
                    <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      Claude is running on this account, but its plan has no 5-hour or weekly
                      limits to show.
                    </p>
                  </UsageEmptyPanel>
                ) : (
                  <UsageProviderCard
                    key={c.key}
                    data={c.data}
                    now={now}
                    title={c.title}
                    subtitle={c.subtitle}
                    plan={pool?.accounts.find((a) => a.id === c.account)?.planLabel}
                    reminders={reminders}
                    limitKey={c.key}
                    use={use(c.account)}
                    reader={
                      statuses[c.account]?.signedIn === false
                        ? undefined
                        : {
                            busy: !!reads.busy[c.account],
                            error: reads.errors[c.account],
                            onRead: () => void reads.read(c.account),
                          }
                    }
                  />
                )),
              )}

              {waitingAccounts.map(
                (account) =>
                  sameLoginCard(account.id, account.id, account.label) ?? (
                    <UsageAccountWaiting
                      key={account.id}
                      tool="claude"
                      name={account.label}
                      signedIn={statuses[account.id]?.signedIn ?? true}
                      projects={pinned[account.id] ?? []}
                      action={use(account.id)}
                    />
                  ),
              )}

              {showClaudeEnable && (
                <UsageEmptyPanel dot={providerMeta("claude").dot} name="Claude">
                  <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    Turn on Claude usage to see how much of your plan you've used in the current
                    5-hour and weekly windows. Your existing setup stays exactly as it is.
                  </p>
                  <button
                    type="button"
                    onClick={() => void setClaudeLimits(true)}
                    disabled={busy}
                    className="mt-3 w-fit rounded-md bg-[var(--accent-green)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-50"
                  >
                    {busy ? "Turning on…" : "Enable"}
                  </button>
                </UsageEmptyPanel>
              )}

              {showClaudeWaiting && (
                <UsageEmptyPanel dot={providerMeta("claude").dot} dim name="Claude">
                  <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    Waiting for a Claude session. Your usage appears here as soon as you run Claude
                    in a project.
                  </p>
                </UsageEmptyPanel>
              )}

              <CodexUsageCards host={host} limits={map} now={now} reminders={reminders} />
            </div>

            <UsageSidebarSection tokensToday={spentToday} />
          </div>
        )}
      </div>

      {loginAccount && claude && (
        <ClaudeAccountSignIn
          source={claude}
          account={loginAccount}
          onClose={() => {
            setLoginAccount(null);
            void reads.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDisable}
        title="Turn off Claude usage"
        confirmLabel="Turn off"
        variant="destructive"
        disabled={busy}
        body={
          <>
            Claude usage meters stop updating and the Claude cards disappear. Codex usage is
            unaffected, and you can turn this back on at any time.
          </>
        }
        onCancel={() => setConfirmDisable(false)}
        onConfirm={() => {
          setConfirmDisable(false);
          void setClaudeLimits(false);
        }}
      />
    </div>
  );
}
