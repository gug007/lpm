import { Folder, Inbox, ListChecks, Send } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkProjectChoices, talkProjectLabel, type TalkPlan } from "../../talk/plan";
import { INBOX } from "../../todos";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow, type TalkRowStatus } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TALK_TIME_FIELD, TALK_VALUE_MENU } from "./talkStyles";

// A to-do Talk heard: the project it's for (or the Inbox), its title, and the
// prompt an agent gets when it's run.
export function TalkTodoRows({ plan, onPicked }: { plan: TalkPlan; onPicked: () => void }) {
  const candidates = useTalkStore((s) => s.candidates);
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const done = useTalkStore((s) => s.done);
  const { edit, approve } = useTalkStore.getState();

  const statusOf = (first: boolean): TalkRowStatus => (done ? "done" : running && first ? "running" : "idle");
  const projectText = plan.project ? talkProjectLabel(plan.project, projects) : INBOX;
  const picks = [
    ...talkProjectChoices(projects, candidates).map((p) => ({ id: p.name, label: p.label })),
    { id: "", label: `${INBOX}, pick a project later` },
  ];

  return (
    <ol className="flex flex-col">
      <TalkPlanRow icon={plan.project ? <Folder size={14} /> : <Inbox size={14} />} status={statusOf(true)} last={false} title="In">
        {running ? (
          <TalkShown>{projectText}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the project"
            picks={picks}
            picked={plan.project}
            onPick={(project) => {
              edit({ project });
              onPicked();
            }}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{projectText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      <TalkPlanRow icon={<ListChecks size={14} />} status={statusOf(false)} last={false} title="To-do">
        {running ? (
          <TalkShown>{plan.label}</TalkShown>
        ) : (
          <input
            value={plan.label}
            onChange={(e) => edit({ label: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void approve();
              }
            }}
            placeholder="A few words that name it"
            aria-label="To-do title"
            className={`${TALK_TIME_FIELD} w-full font-medium`}
          />
        )}
      </TalkPlanRow>
      <TalkPlanRow icon={<Send size={14} />} status={statusOf(false)} last title="Prompt">
        {running ? (
          <TalkShownPrompt text={plan.prompt} />
        ) : (
          <TalkPromptField value={plan.prompt} onChange={(prompt) => edit({ prompt })} onSubmit={() => void approve()} />
        )}
      </TalkPlanRow>
    </ol>
  );
}
