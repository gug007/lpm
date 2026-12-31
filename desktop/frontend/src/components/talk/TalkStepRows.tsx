import { ArrowDown, ArrowUp, Play, Plus, RotateCw, Square, X, Zap } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTalkStore } from "../../store/talk";
import { talkUnitError, talkUnitStatus } from "../../talk/progress";
import {
  TALK_VERBS,
  talkProjectLabel,
  talkVerbLabel,
  type TalkPlan,
  type TalkStep,
  type TalkVerb,
} from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow } from "./TalkPlanRow";
import { TalkServicesMenu } from "./TalkServicesMenu";
import { TalkShown } from "./TalkShown";
import { TalkStepCommand } from "./TalkStepCommand";
import { TALK_ICON_BUTTON, TALK_QUIET_ACTION, TALK_TITLE_MENU } from "./talkStyles";

const VERB_ICON: Record<TalkVerb, typeof Play> = { start: Play, stop: Square, restart: RotateCw, action: Zap };

function stepText(step: TalkStep, project: string): string {
  if (step.do === "action") return `${step.label || step.action} · ${project}`;
  return `${project} · ${step.services.length > 0 ? step.services.join(", ") : "every service"}`;
}

interface TalkStepRowsProps {
  plan: TalkPlan;
  // A "parts" plan's part these rows show.
  part?: number;
  onPicked: () => void;
}

// Services and actions, a row each in the order they run, each with how it
// went once the plan runs. A service step's title switches it between start,
// stop and restart and its value picks the services; any step moves or goes.
export function TalkStepRows({ plan, part, onPicked }: TalkStepRowsProps) {
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const status = useTalkStore(useShallow((s) => plan.steps.map((_, i) => talkUnitStatus(s, part ?? 0, i))));
  const error = useTalkStore((s) => (s.at ? talkUnitError(s, part ?? 0, s.at.step) : ""));
  const { editStep, removeStep, moveStep, addStep } = useTalkStore.getState();
  const first = plan.steps[0];
  const servicesOf = (project: string) => projects.find((p) => p.name === project)?.services ?? [];
  const after = (change: () => void) => () => {
    change();
    onPicked();
  };

  return (
    <div className="flex flex-col gap-1.5">
      <ol className="flex flex-col">
        {plan.steps.map((step, i) => {
          const Icon = VERB_ICON[step.do];
          const project = talkProjectLabel(step.project, projects);
          const services = servicesOf(step.project);
          const verb =
            running || step.do === "action" ? (
              talkVerbLabel(step.do)
            ) : (
              <TalkPickMenu
                ariaLabel="Change what this step does"
                picks={TALK_VERBS}
                picked={step.do}
                onPick={(id) => {
                  editStep(i, { do: id as TalkVerb }, part);
                  onPicked();
                }}
                className={TALK_TITLE_MENU}
              >
                {talkVerbLabel(step.do)}
              </TalkPickMenu>
            );
          return (
            <TalkPlanRow
              key={`${i}-${step.project}-${step.action}`}
              icon={<Icon size={13} />}
              status={status[i] ?? "idle"}
              last={i === plan.steps.length - 1}
              title={verb}
              detail={step.do === "action" && <TalkStepCommand step={step} />}
              note={status[i] === "failed" ? error : undefined}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1">
                {running || step.do === "action" || services.length < 2 ? (
                  <TalkShown>{stepText(step, project)}</TalkShown>
                ) : (
                  <>
                    <span className="shrink-0 truncate text-[13px] font-medium text-[var(--text-primary)]">{project}</span>
                    <TalkServicesMenu
                      services={services}
                      picked={step.services}
                      onChange={(picked) => editStep(i, { services: picked }, part)}
                    />
                  </>
                )}
                {!running && (
                  <span className="ml-auto flex shrink-0 items-center">
                    {plan.steps.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Move this step up"
                          title="Move up"
                          disabled={i === 0}
                          onClick={after(() => moveStep(i, i - 1, part))}
                          className={TALK_ICON_BUTTON}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          aria-label="Move this step down"
                          title="Move down"
                          disabled={i === plan.steps.length - 1}
                          onClick={after(() => moveStep(i, i + 1, part))}
                          className={TALK_ICON_BUTTON}
                        >
                          <ArrowDown size={12} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label="Remove this step"
                      title="Remove"
                      onClick={after(() => removeStep(i, part))}
                      className={TALK_ICON_BUTTON}
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}
              </div>
            </TalkPlanRow>
          );
        })}
      </ol>
      {!running && first && (
        <button
          type="button"
          onClick={after(() => addStep({ do: "start", project: first.project, services: [], action: "", label: "" }, part))}
          className={`${TALK_QUIET_ACTION} self-start`}
        >
          <Plus size={11} aria-hidden className="text-[var(--text-muted)]" />
          Step
        </button>
      )}
    </div>
  );
}
