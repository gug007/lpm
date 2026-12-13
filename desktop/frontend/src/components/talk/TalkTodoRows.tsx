import { CalendarDays, Folder, Inbox, ListChecks, Send } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkProjectChoices, talkProjectLabel, type TalkPlan } from "../../talk/plan";
import { INBOX } from "../../todos";
import { dayLabel } from "../../todoDay";
import { TodoDayPicker } from "../todos/TodoDayPicker";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkLineField } from "./TalkLineField";
import { TalkPlanRow } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TALK_VALUE_MENU } from "./talkStyles";
import { useTalkUnit } from "./useTalkRowStatus";

interface TalkTodoRowsProps {
  plan: TalkPlan;
  // A "parts" plan's part these rows show.
  part?: number;
  candidates: string[];
  onPicked: () => void;
}

// A to-do Talk heard: the project it's for (or the Inbox), its title, the day
// it comes up, and the prompt an agent gets when it's run.
export function TalkTodoRows({ plan, part, candidates, onPicked }: TalkTodoRowsProps) {
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const { status: first, rest, error } = useTalkUnit(part);
  const { edit, approve } = useTalkStore.getState();

  const projectText = plan.project ? talkProjectLabel(plan.project, projects) : INBOX;
  const picks = [
    ...talkProjectChoices(projects, candidates).map((p) => ({ id: p.name, label: p.label })),
    { id: "", label: `${INBOX}, pick a project later` },
  ];

  return (
    <ol className="flex flex-col">
      <TalkPlanRow icon={plan.project ? <Folder size={14} /> : <Inbox size={14} />} status={first} last={false} title="In" note={first === "failed" ? error : undefined}>
        {running ? (
          <TalkShown>{projectText}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the project"
            picks={picks}
            picked={plan.project}
            onPick={(project) => {
              edit({ project }, part);
              onPicked();
            }}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{projectText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      <TalkPlanRow icon={<ListChecks size={14} />} status={rest} last={false} title="To-do">
        {running ? (
          <TalkShown>{plan.label}</TalkShown>
        ) : (
          <TalkLineField
            value={plan.label}
            onChange={(label) => edit({ label }, part)}
            onSubmit={() => void approve()}
            placeholder="A few words that name it"
            ariaLabel="To-do title"
            className="font-medium"
          />
        )}
      </TalkPlanRow>
      <TalkPlanRow icon={<CalendarDays size={14} />} status={rest} last={false} title="Day">
        {running ? (
          <TalkShown>{plan.nextOn ? dayLabel(plan.nextOn, undefined, "short") : "Any day"}</TalkShown>
        ) : (
          <TodoDayPicker value={plan.nextOn} onChange={(nextOn) => edit({ nextOn }, part)} />
        )}
      </TalkPlanRow>
      <TalkPlanRow icon={<Send size={14} />} status={rest} last title="Prompt">
        {running ? (
          <TalkShownPrompt text={plan.prompt} />
        ) : (
          <TalkPromptField value={plan.prompt} onChange={(prompt) => edit({ prompt }, part)} onSubmit={() => void approve()} />
        )}
      </TalkPlanRow>
    </ol>
  );
}
