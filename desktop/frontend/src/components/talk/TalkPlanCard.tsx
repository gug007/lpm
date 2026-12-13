import { useEffect, useRef } from "react";
import { CornerDownLeft } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { talkPlanParts, talkPlanReady, talkProjectLabel, type TalkPlan, type TalkProjectOption } from "../../talk/plan";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "../ui/buttons";
import { FLOATING_CARD } from "../ui/floatingCard";
import { TALK_CANDIDATES_SHOWN } from "./TalkCandidates";
import { TalkCardHeader } from "./TalkCardHeader";
import { TalkHeard } from "./TalkHeard";
import { TalkPartRows } from "./TalkPartRows";
import { TalkPlanRows } from "./TalkPlanRows";

function footNote(plan: TalkPlan, projects: TalkProjectOption[]): string {
  if (plan.kind === "agent" && plan.when === "at") {
    return plan.project ? `Saves an automation in ${talkProjectLabel(plan.project, projects)}` : "Saves an automation";
  }
  if (plan.kind === "send" && plan.when === "done") return "Waits for the agent to finish its turn";
  if (plan.kind === "send" && plan.when === "at") return "Waits in Send later until then";
  if (plan.kind === "todo") return "Kept for later. Nothing runs.";
  if (plan.kind === "parts") return "Runs in order. Nothing runs until you approve";
  return "Nothing runs until you approve";
}

// The card's heading for what the plan does, before, while and after it runs.
function cardTitle(plan: TalkPlan, running: boolean, stuck: boolean): { title: string; subtitle: string } {
  if (stuck) return { title: "The plan stopped", subtitle: "Try that step again, skip it, or stop here" };
  if (plan.kind === "todo") {
    return { title: running ? "Saving the to-do" : "Save this to-do?", subtitle: "Change anything before it's saved" };
  }
  if (running) return { title: "Running the plan", subtitle: "Each step shows how it went" };
  if (plan.kind === "parts") {
    return { title: `Run these ${plan.parts?.length ?? 0} things?`, subtitle: "Change anything before it runs" };
  }
  return { title: plan.todo ? "Run this to-do?" : "Run this plan?", subtitle: "Change anything before it runs" };
}

// The first new agent still asking which project, and the projects it could mean.
function asking(plan: TalkPlan, candidates: string[]): { part?: number; candidates: string[] } | null {
  if (plan.kind !== "parts") return plan.kind === "agent" && !plan.project && candidates.length ? { candidates } : null;
  const i = talkPlanParts(plan).findIndex((p) => p.kind === "agent" && !p.project && (p.candidates?.length ?? 0) > 0);
  return i < 0 ? null : { part: i, candidates: plan.parts![i].candidates! };
}

const typing = (el: EventTarget) =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);

// The plan as rows, every part of it changeable where it stands, and the one
// button that runs it. Nothing happens before Approve; a step that stops the
// run is tried again or skipped from here.
export function TalkPlanCard() {
  const plan = useTalkStore((s) => s.plan);
  const projects = useTalkStore((s) => s.projects);
  const candidates = useTalkStore((s) => s.candidates);
  const changed = useTalkStore((s) => s.changed);
  const phase = useTalkStore((s) => s.phase);
  const stuck = useTalkStore((s) => s.stuck !== null);
  const { approve, close, edit, retry, skip } = useTalkStore.getState();
  const cardRef = useRef<HTMLElement>(null);
  const running = phase === "running";

  // Return and Escape are the card's only while focus is in it. It takes focus
  // as it appears, when the sentence's field that held it has just gone.
  useEffect(() => {
    const held = document.activeElement;
    if (!held || held === document.body) cardRef.current?.focus();
  }, []);

  useEffect(() => {
    if (stuck) cardRef.current?.focus();
  }, [stuck]);

  if (!plan) return null;

  const refocus = () => cardRef.current?.focus();
  const later = (plan.kind === "agent" || plan.kind === "send") && plan.when === "at";
  const heading = cardTitle(plan, running, stuck);
  const go = stuck ? retry : approve;
  const subtitle = !running && changed ? changed : heading.subtitle;

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-labelledby="talk-plan-title"
      className={`${FLOATING_CARD} outline-none`}
      onKeyDown={(e) => {
        if (running && !stuck) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        } else if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          void go();
        } else if (!stuck && /^[1-9]$/.test(e.key) && !typing(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
          const ask = asking(plan, candidates);
          const project = ask?.candidates.slice(0, TALK_CANDIDATES_SHOWN)[Number(e.key) - 1];
          if (!ask || !project) return;
          e.preventDefault();
          edit({ project }, ask.part);
          refocus();
        }
      }}
    >
      <TalkCardHeader id="talk-plan-title" tile="rest" title={heading.title} subtitle={subtitle} />
      <TalkHeard fixed={running} />
      {plan.kind === "parts" ? (
        <TalkPartRows plan={plan} onPicked={refocus} />
      ) : (
        <TalkPlanRows plan={plan} candidates={candidates} onPicked={refocus} />
      )}
      {(!running || stuck) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-[1_1_200px] text-[11px] text-[var(--text-muted)]">
            {stuck ? "Nothing after this step has run" : footNote(plan, projects)}
          </span>
          <button type="button" onClick={close} className={BTN_QUIET}>
            {stuck ? "Close" : "Cancel"}
          </button>
          {stuck && (
            <button type="button" onClick={() => void skip()} className={BTN_SECONDARY}>
              Skip
            </button>
          )}
          <button
            type="button"
            disabled={!stuck && !talkPlanReady(plan)}
            onClick={() => void go()}
            className={`${BTN_PRIMARY} flex items-center gap-2`}
            title="Return"
          >
            {stuck ? "Retry" : later ? "Schedule" : plan.kind === "todo" ? "Save" : "Approve"}
            <CornerDownLeft size={12} aria-hidden className="opacity-60" />
          </button>
        </div>
      )}
    </section>
  );
}
