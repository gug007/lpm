import { arrayMove } from "@dnd-kit/sortable";
import { create } from "zustand";
import { CancelAIGenerate, FocusMainWindow, PeerState, TalkPlan as RequestTalkPlan } from "../../bridge/commands";
import { IS_MIRROR_WINDOW } from "../mirror";
import { peerAliasMap, type PeerClient } from "../peer/usePeerState";
import { agentOptionsForRemote } from "../remoteAgentTabs";
import {
  readTalkReply,
  TALK_CAN,
  talkPlanParts,
  talkPlanReady,
  talkProjects,
  type TalkAnswer,
  type TalkPlan,
  type TalkProjectOption,
  type TalkStep,
  type TalkTab,
} from "../talk/plan";
import { talkUnits, type TalkCursor } from "../talk/progress";
import { runTalkPlan } from "../talk/run";
import { announceTalkRun } from "../talk/announce";
import { talkChangeSummary } from "../talk/change";
import { talkFocus } from "../talk/focus";
import { plainParts } from "../tts/speechParts";
import { useAppStore } from "./app";
import { useSettingsStore } from "./settings";
import { useTTSStore } from "./tts";

// The Talk button's panel: one sentence in, a plan to approve (or an answer to
// a question), then the run.
export type TalkPhase = "closed" | "ask" | "planning" | "plan" | "running" | "failed" | "answer";

// The plan a change is being said to, kept while the change is said and made
// so giving up on it goes back to the plan as it was.
interface TalkBase {
  text: string;
  plan: TalkPlan;
  candidates: string[];
  projects: TalkProjectOption[];
  tabs: TalkTab[];
}

interface TalkState {
  phase: TalkPhase;
  // The sentence's field; the sentence the plan was made from once it's made.
  text: string;
  plan: TalkPlan | null;
  candidates: string[];
  // The projects the sentence was matched against, named as the sidebar names
  // them, a paired computer's with that computer's name.
  projects: TalkProjectOption[];
  // The agents' tabs open when the plan was made, which a "send" plan picks from.
  tabs: TalkTab[];
  // Changes said to the plan since its sentence, in order, and what the last did.
  changes: string[];
  changed: string;
  base: TalkBase | null;
  answer: TalkAnswer | null;
  // Where the run has got to, and why it stopped there when it did ("" when
  // that step's own toast said why).
  at: TalkCursor | null;
  stuck: string | null;
  // The running plan has finished.
  done: boolean;
  failure: { title: string; message: string } | null;
  open: () => void;
  close: () => void;
  toggle: () => void;
  setText: (text: string) => void;
  // `voice`: the sentence came from a take, so an answer is read aloud.
  submit: (text?: string, voice?: boolean) => Promise<void>;
  // `part` is a "parts" plan's part; without it, the plan itself.
  edit: (patch: Partial<TalkPlan>, part?: number) => void;
  editStep: (index: number, patch: Partial<TalkStep>, part?: number) => void;
  removeStep: (index: number, part?: number) => void;
  addStep: (step: TalkStep, part?: number) => void;
  moveStep: (from: number, to: number, part?: number) => void;
  removePart: (part: number) => void;
  approve: () => Promise<void>;
  retry: () => Promise<void>;
  skip: () => Promise<void>;
  askAgain: () => void;
  sayAgain: () => void;
  sayChange: () => void;
}

const RESTING = {
  phase: "closed" as TalkPhase,
  text: "",
  plan: null,
  candidates: [] as string[],
  projects: [] as TalkProjectOption[],
  tabs: [] as TalkTab[],
  changes: [] as string[],
  changed: "",
  base: null,
  answer: null,
  at: null,
  stuck: null,
  done: false,
  failure: null,
};

const DONE_VISIBLE_MS = 900;

let asked = 0;
const genId = (n: number) => `talk-${n}`;

const partOf = (plan: TalkPlan, part?: number): TalkPlan | undefined =>
  part === undefined ? plan : plan.parts?.[part];

function nextUnit(plan: TalkPlan, at: TalkCursor): TalkCursor | null {
  const units = talkUnits(plan);
  return units[units.findIndex((u) => u.part === at.part && u.step === at.step) + 1] ?? null;
}

export const useTalkStore = create<TalkState>()((set, get) => {
  const finish = (plan: TalkPlan) => {
    set({ done: true, at: null, stuck: null });
    const { projects, tabs } = get();
    for (const part of talkPlanParts(plan)) announceTalkRun(part, projects, tabs);
    setTimeout(() => {
      if (get().phase === "running") set(RESTING);
    }, DONE_VISIBLE_MS);
  };

  const run = async (plan: TalkPlan, from: TalkCursor) => {
    set({ phase: "running", at: from, stuck: null });
    const end = await runTalkPlan(plan, { from, onAt: (at) => set({ at }) });
    if (end.done) return finish(plan);
    // Nothing has run yet and the plan is one thing: back to the plan to fix it,
    // or to why it couldn't run when its own toast didn't say.
    const first = from.part === 0 && from.step === 0 && end.at.part === 0 && end.at.step === 0;
    if (first && plan.kind !== "parts" && plan.kind !== "steps") {
      if (end.error) set({ phase: "failed", at: null, failure: { title: "Couldn't run the plan", message: end.error } });
      else set({ phase: "plan", at: null });
      return;
    }
    set({ at: end.at, stuck: end.error });
  };

  // A plan's (or a part's) steps as `change` makes them; null leaves them be.
  const editSteps = (part: number | undefined, change: (steps: TalkStep[], target: TalkPlan) => TalkStep[] | null) => {
    const { plan } = get();
    const target = plan && partOf(plan, part);
    const steps = target && change(target.steps, target);
    if (steps) get().edit({ steps }, part);
  };

  // Back to the plan a change was being said to.
  const restore = (base: TalkBase) =>
    set({ ...base, phase: "plan", base: null, failure: null, answer: null });

  return {
    ...RESTING,

    open: () => {
      if (get().phase === "closed") set({ ...RESTING, phase: "ask" });
    },

    close: () => {
      const { phase, base, stuck } = get();
      if (phase === "running" && stuck === null) return;
      if (phase === "planning") void CancelAIGenerate(genId(asked)).catch(() => {});
      asked += 1;
      if (base && (phase === "ask" || phase === "planning" || phase === "failed")) return restore(base);
      set(RESTING);
    },

    toggle: () => (get().phase === "closed" ? get().open() : get().close()),

    setText: (text) => set({ text }),

    submit: async (spoken, voice = false) => {
      const text = (spoken ?? get().text).trim();
      if (!text || get().phase !== "ask") return;
      const base = get().base;
      const mine = ++asked;
      set({ phase: "planning", text, failure: null });
      const paired: { peers?: PeerClient[] } | null = await PeerState().catch(() => null);
      if (mine !== asked) return;
      const projects = talkProjects(useAppStore.getState().projects, peerAliasMap(paired?.peers ?? []));
      let reply;
      try {
        const raw = await RequestTalkPlan(
          text,
          projects,
          agentOptionsForRemote(),
          TALK_CAN,
          genId(mine),
          talkFocus(),
          base?.plan ?? null,
        );
        reply = readTalkReply(raw);
      } catch (err) {
        reply = readTalkReply({ ok: false, error: String(err) });
      }
      if (mine !== asked || get().phase !== "planning") return;
      if (reply.ok && "answer" in reply) {
        set({ phase: "answer", answer: reply.answer, base: null });
        if (voice && useSettingsStore.getState().ttsEnabled) void useTTSStore.getState().read(plainParts(reply.answer.say), "talk");
        return;
      }
      if (reply.ok) {
        const { plan, candidates, tabs } = reply;
        if (base) {
          set({
            phase: "plan",
            plan,
            candidates,
            tabs,
            projects,
            text: base.text,
            changes: [...get().changes, text],
            changed: talkChangeSummary(base.plan, plan),
            base: null,
          });
          return;
        }
        set({ phase: "plan", plan, candidates, tabs, projects, changes: [], changed: "" });
        return;
      }
      set({
        phase: "failed",
        failure: {
          title: reply.unsupported ? "I can't do that from here" : "Couldn't make the plan",
          message: reply.error,
        },
      });
    },

    edit: (patch, part) => {
      const { plan, phase } = get();
      if (!plan || phase !== "plan") return;
      if (part === undefined) return set({ plan: { ...plan, ...patch } });
      if (!plan.parts?.[part]) return;
      set({ plan: { ...plan, parts: plan.parts.map((p, i) => (i === part ? { ...p, ...patch } : p)) } });
    },

    editStep: (index, patch, part) =>
      editSteps(part, (steps) => (steps[index] ? steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) : null)),

    removeStep: (index, part) => editSteps(part, (steps) => steps.filter((_, i) => i !== index)),

    addStep: (step, part) => editSteps(part, (steps, target) => (target.kind === "steps" ? [...steps, step] : null)),

    moveStep: (from, to, part) =>
      editSteps(part, (steps) =>
        from !== to && steps[from] && to >= 0 && to < steps.length ? arrayMove(steps, from, to) : null,
      ),

    // A part dropped from a plan of several; the one left becomes the plan.
    removePart: (part) => {
      const { plan, phase } = get();
      if (!plan?.parts || phase !== "plan") return;
      const parts = plan.parts.filter((_, i) => i !== part);
      if (parts.length > 1) return set({ plan: { ...plan, parts } });
      const [only] = parts;
      if (!only) return set({ plan: { ...plan, parts } });
      const { candidates = [], ...rest } = only;
      set({ plan: { ...rest }, candidates });
    },

    approve: async () => {
      const { plan, phase } = get();
      if (!plan || phase !== "plan" || !talkPlanReady(plan)) return;
      await run(plan, { part: 0, step: 0 });
    },

    retry: async () => {
      const { plan, at, stuck } = get();
      if (plan && at && stuck !== null) await run(plan, at);
    },

    skip: async () => {
      const { plan, at, stuck } = get();
      if (!plan || !at || stuck === null) return;
      const next = nextUnit(plan, at);
      if (next) await run(plan, next);
      else finish(plan);
    },

    // From a change that failed, back to saying the change; otherwise the sentence again.
    askAgain: () => {
      const { base, phase } = get();
      if (base && phase === "failed") return set({ phase: "ask", failure: null });
      reask(base?.text ?? get().text);
    },

    // A change that failed is said again to the same plan.
    sayAgain: () => {
      const { base, phase } = get();
      if (base && phase === "failed") return set({ phase: "ask", text: "", failure: null });
      reask("");
    },

    // The plan stays as it is while a change to it is said, then made.
    sayChange: () => {
      const { phase, plan, candidates, projects, tabs, text } = get();
      if (phase !== "plan" || !plan) return;
      set({ phase: "ask", text: "", base: { text, plan, candidates, projects, tabs } });
    },
  };
});

// Back to the question with `text` in the field, giving up a plan still on
// its way. An empty field starts a new take where VoiceToText is installed.
function reask(text: string): void {
  const { phase } = useTalkStore.getState();
  if (phase !== "failed" && phase !== "plan" && phase !== "planning" && phase !== "answer") return;
  if (phase === "planning") void CancelAIGenerate(genId(asked)).catch(() => {});
  asked += 1;
  useTalkStore.setState({ ...RESTING, phase: "ask", text });
}

// A detached window has no panel of its own, so the main window shows it.
export function toggleTalk(): void {
  if (IS_MIRROR_WINDOW) void FocusMainWindow(undefined, "talk");
  else useTalkStore.getState().toggle();
}
