import { Send, SquareTerminal } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkTabLabel, type TalkPlan } from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TalkWhenRow } from "./TalkWhenRow";
import { TALK_VALUE_MENU } from "./talkStyles";
import { useTalkUnit } from "./useTalkRowStatus";

// A message for an agent already open: which tab gets it, when, and what it says.
export function TalkSendRows({ plan, part, onPicked }: { plan: TalkPlan; part?: number; onPicked: () => void }) {
  const tabs = useTalkStore((s) => s.tabs);
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const { status: first, rest, error } = useTalkUnit(part);
  const { edit, approve } = useTalkStore.getState();

  const tabText = talkTabLabel(plan.tab, tabs, projects);
  const picks = tabs.map((t) => ({ id: t.key, label: talkTabLabel(t.key, tabs, projects) }));

  return (
    <ol className="flex flex-col">
      <TalkPlanRow
        icon={<SquareTerminal size={14} />}
        status={first}
        last={false}
        note={first === "failed" ? error : undefined}
        title="Send to"
      >
        {running ? (
          <TalkShown>{tabText}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the agent it goes to"
            picks={picks}
            picked={plan.tab}
            onPick={(key) => {
              const tab = tabs.find((t) => t.key === key);
              if (tab) edit({ tab: key, project: tab.project, agent: tab.agent }, part);
              onPicked();
            }}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{tabText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      <TalkWhenRow plan={plan} part={part} status={rest} onPicked={onPicked} />
      <TalkPlanRow icon={<Send size={14} />} status={rest} last title="Send">
        {running ? (
          <TalkShownPrompt text={plan.prompt} />
        ) : (
          <TalkPromptField value={plan.prompt} onChange={(prompt) => edit({ prompt }, part)} onSubmit={() => void approve()} />
        )}
      </TalkPlanRow>
    </ol>
  );
}
