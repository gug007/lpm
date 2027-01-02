import { useMemo } from "react";
import { accountLabel } from "../claudePoolText";
import { followersOf } from "../claudeProjectPool";
import { useBusyClaudeTabs } from "../hooks/useBusyClaudeTabs";
import { useKnownClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useTabMoveTicks } from "../hooks/useTabMoveTicks";
import { MACHINE } from "../machineWords";
import { peerSlugOf } from "../peer/markers";
import { projectsAndFollowersText } from "../projectsText";
import { useAppStore } from "../store/app";
import { useAwayClaudeTabs } from "../store/awayClaudeTabs";
import { useMachineClaudeStore } from "../store/machineClaude";
import { answerTabAccountQuestion, dismissTabAccountQuestion, useTabAccountQuestion } from "../store/claudeAccountPick";
import { AwayClaudeTabsSection } from "./AwayClaudeTabsSection";
import { ClaudeTabAccountList } from "./ClaudeTabAccountList";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { TEXT_ACTION } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";

/** Asked when one account is picked for projects whose Claude tabs, or those of
 *  the copies that follow them, run on another: every such tab, each project's
 *  selected one ticked, to move along with the pick, or none to keep the
 *  account for new sessions only. After lpm switched accounts itself, it asks
 *  only about the tabs left behind, with the idle ones ticked. A tab that isn't
 *  running, or is in a copy with its own account, is listed but never ticked.
 *  A connected computer with the same projects can change along, its tabs under
 *  its name. */
export function ClaudeTabAccountQuestion() {
  const question = useTabAccountQuestion((s) => s.question);
  const projects = useAppStore((s) => s.projects);
  const machine = useKnownClaudeAccountsOf(question?.projectNames[0] ?? null);
  const aliases = useMachineClaudeStore((s) => s.aliases);
  const away = useAwayClaudeTabs((s) => s.away);
  const busy = useBusyClaudeTabs(
    useMemo(
      () => [...(question?.asked ?? []), ...away.flatMap((a) => a.tabs ?? [])].map((p) => p.projectName),
      [question, away],
    ),
  );
  const ticks = useTabMoveTicks(question, away, busy);

  if (!question) return null;

  const { projectNames, asked, account, choice } = question;
  const label = (id: string) => accountLabel(id, machine?.pool ?? null, machine?.accounts);
  const to = label(account);
  const slug = peerSlugOf(projectNames[0]);
  const where = slug ? ` on ${aliases[slug] ?? MACHINE.anotherMachine}` : "";
  const several =
    choice === null ||
    asked.length > 1 ||
    away.length > 0 ||
    projectNames.length + followersOf(projectNames, projects).length > 1;
  const { going, all } = ticks;
  const count = going.length;
  const asksThere = away.flatMap((a) => a.tabs ?? []);
  const closed = [...asked, ...asksThere].flatMap((p) => p.tabs.filter((t) => t.closed).map((t) => t.id));
  const interrupts = going.some((id) => busy.working.has(id));
  const asks = going.some((id) => busy.waiting.has(id));
  // Another computer's account goes by its own name there.
  const onto = asksThere.some((p) => p.tabs.some((t) => going.includes(t.id))) ? "its new account" : to;
  const bulk = several && ticks.movable > 1;

  return (
    <ConfirmDialog
      open
      title={`Move ${closed.length > 0 ? "" : "open "}tabs to ${to}?`}
      widthClassName="w-[500px]"
      body={
        <>
          <p>
            {choice
              ? `New Claude sessions in ${projectsAndFollowersText(projectNames, projects)}${where} will start on ${to}.`
              : `New Claude sessions already start on ${to}.`}{" "}
            Tick the tabs that should move too. The rest stay where they are.
          </p>
          {bulk && (
            <div className="mt-2 flex justify-end">
              <button type="button" onClick={ticks.toggleAll} className={TEXT_ACTION}>
                {all ? "Select none" : "Select all"}
              </button>
            </div>
          )}
          <div
            className={`${bulk ? "mt-1" : "mt-3"} max-h-[45vh] divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]`}
          >
            {asked.map((p) => (
              <ClaudeTabAccountList
                key={p.projectName}
                project={p}
                heading={several ? displayNameForProjectName(p.projectName, projects) : undefined}
                account={account}
                labelOf={label}
                busy={busy}
                ticked={going}
                onToggle={ticks.toggle}
              />
            ))}
            {away.map((a) => (
              <AwayClaudeTabsSection
                key={a.slug}
                away={a}
                on={ticks.isOn(a)}
                to={to}
                busy={busy}
                ticked={going}
                onUse={(on) => ticks.use(a, on)}
                onToggle={ticks.toggle}
              />
            ))}
          </div>
          {interrupts && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab where Claude is working has its turn interrupted, then picks up on {onto}.
            </p>
          )}
          {asks && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab waiting for your answer has its question closed, then picks up on {onto}, where Claude can ask again.
            </p>
          )}
          {going.some((id) => closed.includes(id)) && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab that isn't running opens on {onto} with its project. Claude may ask to copy the conversation first.
            </p>
          )}
        </>
      }
      secondaryLabel={choice ? "New sessions only" : undefined}
      onSecondary={() => void answerTabAccountQuestion([], going)}
      confirmLabel={count === 0 ? "Move tabs" : count === 1 ? "Move 1 tab" : `Move ${count} tabs`}
      confirmDisabled={count === 0}
      onConfirm={() => void answerTabAccountQuestion(going)}
      onCancel={dismissTabAccountQuestion}
    />
  );
}
