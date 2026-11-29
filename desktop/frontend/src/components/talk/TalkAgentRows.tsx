import { Copy, Folder, GitBranch, Send, Sparkles } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import {
  TALK_AGENTS,
  TALK_PLACES,
  WHICH_PROJECT,
  talkAgentLabel,
  talkPlaceLabel,
  talkProjectChoices,
  talkProjectLabel,
  type TalkPlace,
  type TalkPlan,
} from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow, type TalkRowStatus } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TalkWhenRow } from "./TalkWhenRow";
import { TALK_TITLE_MENU, TALK_VALUE_MENU } from "./talkStyles";

const PLACE_ICON: Record<TalkPlace, typeof Copy> = { copy: Copy, worktree: GitBranch, here: Folder };
const PLACE_PICKS = TALK_PLACES.map((p) => ({ id: p.id, label: p.choice }));

// A new agent's plan: where it starts, which agent, when (only once a time is
// said), and what it's told.
export function TalkAgentRows({ plan, onPicked }: { plan: TalkPlan; onPicked: () => void }) {
  const candidates = useTalkStore((s) => s.candidates);
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const done = useTalkStore((s) => s.done);
  const { edit, approve } = useTalkStore.getState();

  const statusOf = (first: boolean): TalkRowStatus => (done ? "done" : running && first ? "running" : "idle");
  const PlaceIcon = PLACE_ICON[plan.where];
  const pick = (patch: Partial<TalkPlan>) => {
    edit(patch);
    onPicked();
  };
  const projectText = plan.project ? talkProjectLabel(plan.project, projects) : WHICH_PROJECT;
  const timed = plan.when === "at";

  return (
    <ol className="flex flex-col">
      <TalkPlanRow
        icon={<PlaceIcon size={14} />}
        status={statusOf(true)}
        last={false}
        title={
          running ? (
            talkPlaceLabel(plan.where)
          ) : (
            <TalkPickMenu
              ariaLabel="Change where it runs"
              picks={PLACE_PICKS}
              picked={plan.where}
              onPick={(where) => pick({ where: where as TalkPlace })}
              className={TALK_TITLE_MENU}
            >
              {talkPlaceLabel(plan.where)}
            </TalkPickMenu>
          )
        }
      >
        {running ? (
          <TalkShown>{projectText}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the project"
            picks={talkProjectChoices(projects, candidates).map((p) => ({ id: p.name, label: p.label }))}
            picked={plan.project}
            onPick={(project) => pick({ project })}
            className={TALK_VALUE_MENU}
          >
            <span className={`truncate ${plan.project ? "" : "text-[var(--accent-amber-text)]"}`}>{projectText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      <TalkPlanRow
        icon={<Sparkles size={14} className={plan.agent === "claude" ? "text-[var(--accent-claude)]" : undefined} />}
        status={statusOf(false)}
        last={false}
        title="Start"
      >
        {running ? (
          <TalkShown>{talkAgentLabel(plan.agent)}</TalkShown>
        ) : (
          <TalkPickMenu
            ariaLabel="Change the agent"
            picks={TALK_AGENTS}
            picked={plan.agent}
            onPick={(agent) => pick({ agent })}
            className={TALK_VALUE_MENU}
          >
            <span className="truncate">{talkAgentLabel(plan.agent)}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      {timed && <TalkWhenRow plan={plan} status={statusOf(false)} onPicked={onPicked} />}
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
