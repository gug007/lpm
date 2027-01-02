import { useEffect, useMemo, useRef, useState } from "react";
import { accountLabel } from "../claudePoolText";
import { followersOf } from "../claudeProjectPool";
import { useBusyClaudeTabs } from "../hooks/useBusyClaudeTabs";
import { useKnownClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { projectsAndFollowersText } from "../projectsText";
import { useAppStore } from "../store/app";
import { answerTabAccountQuestion, dismissTabAccountQuestion, useTabAccountQuestion } from "../store/claudeAccountPick";
import { ClaudeTabAccountList } from "./ClaudeTabAccountList";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { TEXT_ACTION } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";

/** Asked when one account is picked for projects whose Claude tabs, or those of
 *  the copies that follow them, run on another: every such tab, each project's
 *  selected one ticked, to move along with the pick, or none to keep the
 *  account for new sessions only. After lpm switched accounts itself, it asks
 *  only about the tabs left behind, with the idle ones ticked. A tab that isn't
 *  running, or is in a copy with its own account, is listed but never ticked. */
export function ClaudeTabAccountQuestion() {
  const question = useTabAccountQuestion((s) => s.question);
  const projects = useAppStore((s) => s.projects);
  const machine = useKnownClaudeAccountsOf(question?.projectNames[0] ?? null);
  const [ticked, setTicked] = useState<string[]>([]);
  const busy = useBusyClaudeTabs(useMemo(() => question?.asked.map((p) => p.projectName) ?? [], [question]));
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const interrupts = ticked.some((id) => busy.working.has(id));
  const asks = ticked.some((id) => busy.waiting.has(id));

  useEffect(() => {
    const { working, waiting } = busyRef.current;
    const first = question?.asked.flatMap((p) =>
      p.tabs.filter((t) => {
        if (t.closed || p.own) return false;
        return question.choice ? t.id === p.selected && t.from !== question.account : !working.has(t.id) && !waiting.has(t.id);
      }),
    );
    setTicked(first?.map((t) => t.id) ?? []);
  }, [question]);

  if (!question) return null;

  const { projectNames, asked, account, choice } = question;
  const label = (id: string) => accountLabel(id, machine?.pool ?? null, machine?.accounts);
  const to = label(account);
  const several = choice === null || asked.length > 1 || projectNames.length + followersOf(projectNames, projects).length > 1;
  const toggle = (id: string) =>
    setTicked((was) => (was.includes(id) ? was.filter((t) => t !== id) : [...was, id]));
  const movable = asked.flatMap((p) => p.tabs.filter((t) => t.from !== account).map((t) => t.id));
  const closed = asked.flatMap((p) => p.tabs.filter((t) => t.closed).map((t) => t.id));
  const count = ticked.length;
  const all = count === movable.length;
  const bulk = several && movable.length > 1;

  return (
    <ConfirmDialog
      open
      title={`Move ${closed.length > 0 ? "" : "open "}tabs to ${to}?`}
      widthClassName="w-[500px]"
      body={
        <>
          <p>
            {choice
              ? `New Claude sessions in ${projectsAndFollowersText(projectNames, projects)} will start on ${to}.`
              : `New Claude sessions already start on ${to}.`}{" "}
            Tick the tabs that should move too. The rest stay where they are.
          </p>
          {bulk && (
            <div className="mt-2 flex justify-end">
              <button type="button" onClick={() => setTicked(all ? [] : movable)} className={TEXT_ACTION}>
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
                ticked={ticked}
                onToggle={toggle}
              />
            ))}
          </div>
          {interrupts && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab where Claude is working has its turn interrupted, then picks up on {to}.
            </p>
          )}
          {asks && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab waiting for your answer has its question closed, then picks up on {to}, where Claude can ask again.
            </p>
          )}
          {ticked.some((id) => closed.includes(id)) && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              A tab that isn't running opens on {to} with its project. Claude may ask to copy the conversation first.
            </p>
          )}
        </>
      }
      secondaryLabel={choice ? "New sessions only" : undefined}
      onSecondary={() => void answerTabAccountQuestion([])}
      confirmLabel={count === 0 ? "Move tabs" : count === 1 ? "Move 1 tab" : `Move ${count} tabs`}
      confirmDisabled={count === 0}
      onConfirm={() => void answerTabAccountQuestion(ticked)}
      onCancel={dismissTabAccountQuestion}
    />
  );
}
