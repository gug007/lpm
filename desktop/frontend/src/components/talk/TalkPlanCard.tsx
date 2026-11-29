import { useEffect, useRef } from "react";
import { CornerDownLeft } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkPlanReady, talkProjectLabel, type TalkPlan, type TalkProjectOption } from "../../talk/plan";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { FLOATING_CARD } from "../ui/floatingCard";
import { TalkAgentRows } from "./TalkAgentRows";
import { TalkCardHeader } from "./TalkCardHeader";
import { TalkHeard } from "./TalkHeard";
import { TalkSendRows } from "./TalkSendRows";
import { TalkStepRows } from "./TalkStepRows";

function footNote(plan: TalkPlan, projects: TalkProjectOption[]): string {
  if (plan.kind === "agent" && plan.when === "at") {
    return plan.project ? `Saves an automation in ${talkProjectLabel(plan.project, projects)}` : "Saves an automation";
  }
  if (plan.kind === "send" && plan.when === "done") return "Waits for the agent to finish its turn";
  if (plan.kind === "send" && plan.when === "at") return "Waits in Send later until then";
  return "Nothing runs until you approve";
}

// The plan as rows, every part of it changeable where it stands, and the one
// button that runs it. Nothing happens before Approve.
export function TalkPlanCard() {
  const plan = useTalkStore((s) => s.plan);
  const projects = useTalkStore((s) => s.projects);
  const phase = useTalkStore((s) => s.phase);
  const { approve, close } = useTalkStore.getState();
  const cardRef = useRef<HTMLElement>(null);
  const running = phase === "running";

  // Return and Escape are the card's only while focus is in it. It takes focus
  // as it appears, when the sentence's field that held it has just gone.
  useEffect(() => {
    const held = document.activeElement;
    if (!held || held === document.body) cardRef.current?.focus();
  }, []);

  if (!plan) return null;

  const refocus = () => cardRef.current?.focus();
  const later = plan.kind !== "steps" && plan.when === "at";

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-labelledby="talk-plan-title"
      className={`${FLOATING_CARD} outline-none`}
      onKeyDown={(e) => {
        if (running) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        } else if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          void approve();
        }
      }}
    >
      <TalkCardHeader
        id="talk-plan-title"
        tile="rest"
        title={running ? "Running the plan" : "Run this plan?"}
        subtitle={running ? "Starting it now" : "Change anything before it runs"}
      />
      <TalkHeard fixed={running} />
      {plan.kind === "steps" ? (
        <TalkStepRows plan={plan} onPicked={refocus} />
      ) : plan.kind === "send" ? (
        <TalkSendRows plan={plan} onPicked={refocus} />
      ) : (
        <TalkAgentRows plan={plan} onPicked={refocus} />
      )}
      {!running && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">{footNote(plan, projects)}</span>
          <button type="button" onClick={close} className={BTN_QUIET}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!talkPlanReady(plan)}
            onClick={() => void approve()}
            className={`${BTN_PRIMARY} flex items-center gap-2`}
            title="Return"
          >
            {later ? "Schedule" : "Approve"}
            <CornerDownLeft size={12} aria-hidden className="opacity-60" />
          </button>
        </div>
      )}
    </section>
  );
}
