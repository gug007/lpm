import { Play, RotateCw, Square, X, Zap } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import {
  TALK_VERBS,
  talkProjectLabel,
  talkVerbLabel,
  type TalkPlan,
  type TalkStep,
  type TalkVerb,
} from "../../talk/plan";
import { TalkPickMenu } from "./TalkPickMenu";
import { TalkPlanRow, type TalkRowStatus } from "./TalkPlanRow";
import { TalkShown } from "./TalkShown";
import { TALK_TITLE_MENU } from "./talkStyles";

const VERB_ICON: Record<TalkVerb, typeof Play> = { start: Play, stop: Square, restart: RotateCw, action: Zap };

function stepText(step: TalkStep, project: string): string {
  if (step.do === "action") return `${step.label || step.action} · ${project}`;
  return `${project} · ${step.services.length > 0 ? step.services.join(", ") : "every service"}`;
}

// Services and actions, a row each in the order they run. A service step's
// title switches it between start, stop and restart; any step can be dropped.
export function TalkStepRows({ plan, onPicked }: { plan: TalkPlan; onPicked: () => void }) {
  const projects = useTalkStore((s) => s.projects);
  const running = useTalkStore((s) => s.phase === "running");
  const done = useTalkStore((s) => s.done);
  const { editStep, removeStep } = useTalkStore.getState();

  const statusOf = (i: number): TalkRowStatus => (done ? "done" : running && i === 0 ? "running" : "idle");

  return (
    <ol className="flex flex-col">
      {plan.steps.map((step, i) => {
        const Icon = VERB_ICON[step.do];
        const verb =
          running || step.do === "action" ? (
            talkVerbLabel(step.do)
          ) : (
            <TalkPickMenu
              ariaLabel="Change what this step does"
              picks={TALK_VERBS}
              picked={step.do}
              onPick={(id) => {
                editStep(i, { do: id as TalkVerb });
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
            status={statusOf(i)}
            last={i === plan.steps.length - 1}
            title={verb}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <TalkShown>{stepText(step, talkProjectLabel(step.project, projects))}</TalkShown>
              {!running && (
                <button
                  type="button"
                  aria-label="Remove this step"
                  title="Remove"
                  onClick={() => {
                    removeStep(i);
                    onPicked();
                  }}
                  className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </TalkPlanRow>
        );
      })}
    </ol>
  );
}
