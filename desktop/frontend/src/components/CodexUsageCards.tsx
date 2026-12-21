import { MAIN_LOGIN } from "../claudePoolText";
import type { AgentLimitsMap } from "../hooks/useAgentLimits";
import { useCodexAccountsOn } from "../hooks/useCodexAccountsOf";
import type { LimitRemindersState } from "../hooks/useLimitReminders";
import { limitsKey } from "../sidebarUsage";
import { providerMeta } from "./stats/limitsFormat";
import { UsageAccountWaiting } from "./UsageAccountWaiting";
import { UsageEmptyPanel } from "./UsageEmptyPanel";
import { UsageProviderCard } from "./UsageProviderCard";
import { UsageSameLoginCard } from "./UsageSameLoginCard";

interface CodexUsageCardsProps {
  // The paired machine shown; null for this computer.
  host: string | null;
  limits: AgentLimitsMap;
  now: number;
  reminders?: LimitRemindersState;
}

const MAIN_TITLE = "Codex";

/** The Usage window's Codex cards: one for the main login, then one for each
 *  account added in Settings. */
export function CodexUsageCards({ host, limits, now, reminders }: CodexUsageCardsProps) {
  const machine = useCodexAccountsOn(host);
  const accounts = machine?.accounts ?? [];
  const statuses = machine?.statuses ?? {};
  const titleOf = (id: string) => accounts.find((a) => a.id === id)?.label ?? MAIN_TITLE;

  return (
    <>
      {!limits.codex && accounts.length === 0 && (
        <UsageEmptyPanel dot={providerMeta("codex").dot} dim name={MAIN_TITLE}>
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Codex usage appears here automatically the first time you run Codex in a project.
          </p>
        </UsageEmptyPanel>
      )}
      {[MAIN_LOGIN, ...accounts.map((a) => a.id)].map((id) => {
        const limitKey = limitsKey("codex", id);
        const data = limits[limitKey];
        const { email, sameAs, signedIn } = statuses[id] ?? {};
        if (sameAs) {
          return (
            <UsageSameLoginCard key={id} tool="codex" name={titleOf(id)} email={email} sameAsName={titleOf(sameAs)} />
          );
        }
        if (data) {
          return (
            <UsageProviderCard
              key={id}
              data={data}
              now={now}
              title={titleOf(id)}
              subtitle={email || undefined}
              reminders={reminders}
              limitKey={limitKey}
            />
          );
        }
        if (id === MAIN_LOGIN) return null;
        return (
          <UsageAccountWaiting
            key={id}
            tool="codex"
            name={titleOf(id)}
            signedIn={signedIn ?? true}
            projects={machine?.usage[id] ?? []}
          />
        );
      })}
    </>
  );
}
