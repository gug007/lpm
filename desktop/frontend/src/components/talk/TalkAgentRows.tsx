import { Copy, Folder, GitBranch, Send, Sparkles, Tag } from "lucide-react";
import { resolveNewTabPick } from "../../newTabPick";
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
import type { AICLI } from "../../types";
import { TalkCandidates } from "./TalkCandidates";
import { TalkModelMenus, talkModelText } from "./TalkModelMenus";
import { TalkLineField } from "./TalkLineField";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow } from "./TalkPlanRow";
import { TalkPromptField } from "./TalkPromptField";
import { TalkShown } from "./TalkShown";
import { TalkShownPrompt } from "./TalkShownPrompt";
import { TalkWhenRow } from "./TalkWhenRow";
import { TALK_TITLE_MENU, TALK_VALUE_MENU } from "./talkStyles";
import { useTalkUnit } from "./useTalkRowStatus";

const PLACE_ICON: Record<TalkPlace, typeof Copy> = { copy: Copy, worktree: GitBranch, here: Folder };
const PLACE_PICKS = TALK_PLACES.map((p) => ({ id: p.id, label: p.choice }));

interface TalkAgentRowsProps {
  plan: TalkPlan;
  // A "parts" plan's part these rows show.
  part?: number;
  candidates: string[];
  onPicked: () => void;
}

// A new agent's plan: where it starts (and the copy's name), which agent on
// which model, when (only once a time is said), and what it's told.
export function TalkAgentRows({ plan, part, candidates, onPicked }: TalkAgentRowsProps) {
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const { status: first, rest, error } = useTalkUnit(part);
  const { edit, approve } = useTalkStore.getState();

  const PlaceIcon = PLACE_ICON[plan.where];
  const pick = (patch: Partial<TalkPlan>) => {
    edit(patch, part);
    onPicked();
  };
  const projectText = plan.project ? talkProjectLabel(plan.project, projects) : WHICH_PROJECT;
  const projectPicks = talkProjectChoices(projects, candidates).map((p) => ({ id: p.name, label: p.label }));
  const timed = plan.when === "at";
  const copied = plan.where !== "here";
  const modelText = talkModelText(plan.agent, plan.model, plan.effort);

  return (
    <ol className="flex flex-col">
      <TalkPlanRow
        icon={<PlaceIcon size={14} />}
        status={first}
        last={false}
        note={first === "failed" ? error : undefined}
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
        ) : !plan.project && candidates.length > 0 ? (
          <TalkCandidates
            candidates={candidates}
            projects={projects}
            picks={projectPicks}
            onPick={(project) => pick({ project })}
          />
        ) : (
          <TalkPickMenu
            ariaLabel="Change the project"
            picks={projectPicks}
            picked={plan.project}
            onPick={(project) => pick({ project })}
            className={TALK_VALUE_MENU}
          >
            <span className={`truncate ${plan.project ? "" : "text-[var(--accent-amber-text)]"}`}>{projectText}</span>
          </TalkPickMenu>
        )}
      </TalkPlanRow>
      {copied && (
        <TalkPlanRow icon={<Tag size={14} />} status={rest} last={false} title="Name">
          {running ? (
            <TalkShown>{plan.label || "Default name"}</TalkShown>
          ) : (
            <TalkLineField
              value={plan.label}
              onChange={(label) => edit({ label }, part)}
              onSubmit={() => void approve()}
              placeholder="Empty uses the default name"
              ariaLabel={plan.where === "worktree" ? "Worktree name" : "Copy name"}
            />
          )}
        </TalkPlanRow>
      )}
      <TalkPlanRow
        icon={<Sparkles size={14} className={plan.agent === "claude" ? "text-[var(--accent-claude)]" : undefined} />}
        status={rest}
        last={false}
        title="Start"
      >
        {running ? (
          <TalkShown>{modelText ? `${talkAgentLabel(plan.agent)} · ${modelText}` : talkAgentLabel(plan.agent)}</TalkShown>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <TalkPickMenu
              ariaLabel="Change the agent"
              picks={TALK_AGENTS}
              picked={plan.agent}
              onPick={(agent) => pick(resolveNewTabPick(agent as AICLI, plan))}
              className={TALK_VALUE_MENU}
            >
              <span className="truncate">{talkAgentLabel(plan.agent)}</span>
            </TalkPickMenu>
            <TalkModelMenus agent={plan.agent} model={plan.model} effort={plan.effort} onPick={pick} />
          </div>
        )}
      </TalkPlanRow>
      {timed && <TalkWhenRow plan={plan} part={part} status={rest} onPicked={onPicked} />}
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
