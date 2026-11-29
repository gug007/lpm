import { Send, SquareTerminal } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkTabLabel, type TalkPlan } from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow, type TalkRowStatus } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TalkWhenRow } from "./TalkWhenRow";
import { TALK_VALUE_MENU } from "./talkStyles";

// A message for an agent already open: which tab gets it, when, and what it says.
export function TalkSendRows({ plan, onPicked }: { plan: TalkPlan; onPicked: () => void }) {
  const tabs = useTalkStore((s) => s.tabs);
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const done = useTalkStore((s) => s.done);
  const { edit, approve } = useTalkStore.getState();

  const statusOf = (first: boolean): TalkRowStatus => (done ? "done" : running && first ? "running" : "idle");
  const tabText = talkTabLabel(plan.tab, tabs, projects);
  const picks = tabs.map((t) => ({ id: t.key, label: talkTabLabel(t.key, tabs, projects) }));

  return (
    <ol className="flex flex-col">
      <TalkPlanRow icon={<SquareTerminal size={14} />} status={statusOf(true)} last={false} title="Send to">
        {running ? (
          <TalkShown>{tabText}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the agent it goes to"
            picks={picks}
            picked={plan.tab}
            onPick={(key) => {
              const tab = tabs.find((t) => t.key === key);
              if (tab) edit({ tab: key, project: tab.project, agent: tab.agent });
              onPicked();
            }}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{tabText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      <TalkWhenRow plan={plan} status={statusOf(false)} onPicked={onPicked} />
      <TalkPlanRow icon={<Send size={14} />} status={statusOf(false)} last title="Send">
        {running ? (
          <TalkShownPrompt text={plan.prompt} />
        ) : (
          <TalkPromptField value={plan.prompt} onChange={(prompt) => edit({ prompt })} onSubmit={() => void approve()} />
        )}
      </TalkPlanRow>
    </ol>
  );
}
