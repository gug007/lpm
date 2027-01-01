import { MAIN_LOGIN, cardTitle } from "../claudePoolText";
import { projectCodexAccount } from "../codexProjectAccount";
import type { AgentLimitsMap } from "../hooks/useAgentLimits";
import { useCodexAccountsOn } from "../hooks/useCodexAccountsOf";
import type { LimitRemindersState } from "../hooks/useLimitReminders";
import { useUsageProject } from "../hooks/useUsageProject";
import { limitsKey } from "../sidebarUsage";
import { useAppStore } from "../store/app";
import { pickCodexAccount } from "../store/codexAccountPick";
import { providerMeta } from "./stats/limitsFormat";
import { UsageAccountWaiting } from "./UsageAccountWaiting";
import { UsageEmptyPanel } from "./UsageEmptyPanel";
import { UsageProviderCard } from "./UsageProviderCard";
import { UsageSameLoginCard } from "./UsageSameLoginCard";
import { UsageUseHere } from "./UsageUseHere";

interface CodexUsageCardsProps {
  // The paired machine shown; null for this computer.
  host: string | null;
  limits: AgentLimitsMap;
  now: number;
  reminders?: LimitRemindersState;
}

/** The Usage window's Codex cards: one for the main login, then one for each
 *  account added in Settings. */
export function CodexUsageCards({ host, limits, now, reminders }: CodexUsageCardsProps) {
  const machine = useCodexAccountsOn(host);
  const accounts = machine?.accounts ?? [];
  const statuses = machine?.statuses ?? {};
  const titleOf = (id: string) => cardTitle("Codex", id, machine?.mainLabel, accounts);
  const here = useUsageProject(host);
  const projects = useAppStore((s) => s.projects);
  const inUse = here && projectCodexAccount(here.project, projects, accounts);

  const use = (id: string) =>
    here && accounts.length > 0 && statuses[id]?.signedIn !== false ? (
      <UsageUseHere
        project={here.label}
        inUse={inUse === id}
        onUse={() => void pickCodexAccount(here.project.name, id === MAIN_LOGIN ? "" : id)}
      />
    ) : undefined;

  return (
    <>
      {!limits.codex && accounts.length === 0 && (
        <UsageEmptyPanel dot={providerMeta("codex").dot} dim name="Codex">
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
              use={use(id)}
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
            action={use(id)}
          />
        );
      })}
    </>
  );
}
