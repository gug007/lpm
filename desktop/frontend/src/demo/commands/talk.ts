import type { CommandMap } from "../backend";
import { todoTitle } from "../../todos";
import { demoWaitingTodos } from "./todos";
import {
  fullTalkPlan,
  type TalkAgentOption,
  type TalkPlace,
  type TalkPlan,
  type TalkProjectOption,
  type TalkReply,
  type TalkVerb,
} from "../../talk/plan";

const VERBS: TalkVerb[] = ["restart", "start", "stop"];

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "tonight", "tomorrow", "every day", "weekdays": when a demo sentence says it.
function demoTiming(lower: string, now = new Date()): Partial<TalkPlan> {
  const repeat = /\bweekdays?\b/.test(lower)
    ? "weekdays"
    : /\bevery (day|morning|night)\b|\bdaily\b/.test(lower)
      ? "daily"
      : /\bevery (week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(lower)
        ? "weekly"
        : "";
  const tonight = lower.includes("tonight");
  const tomorrow = lower.includes("tomorrow");
  if (!repeat && !tonight && !tomorrow) return {};
  const at = new Date(now);
  at.setHours(tonight ? 22 : 9, 0, 0, 0);
  if (tomorrow || at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return { when: "at", at: at.getTime(), repeat };
}

// "start saas-app", "run Deploy preview in saas-app": services and actions.
function demoSteps(lower: string, project: TalkProjectOption): TalkPlan | null {
  const action = project.actions.find((a) => lower.includes(a.label.toLowerCase()) || lower.includes(a.name.toLowerCase()));
  if (action && /\brun\b/.test(lower)) {
    return fullTalkPlan({
      kind: "steps",
      steps: [{ do: "action", project: project.name, services: [], action: action.name, label: action.label }],
    });
  }
  const verb = VERBS.find((v) => new RegExp(`^${v}\\b`).test(lower));
  if (!verb) return null;
  const services = project.services.filter((s) => new RegExp(`\\b${escaped(s.toLowerCase())}\\b`).test(lower));
  return fullTalkPlan({ kind: "steps", steps: [{ do: verb, project: project.name, services, action: "", label: "" }] });
}

// "add a to-do for saas-app: retry the webhook": a to-do, its title the first
// words of what's to be done.
function demoTodo(said: string, lower: string, project: TalkProjectOption | undefined): TalkPlan | null {
  if (!/\b(add|save|note|remember)\b.*\bto-?do\b|\bto-?do\b.*:/.test(lower)) return null;
  const task = (said.includes(":") ? said.slice(said.indexOf(":") + 1) : said).trim();
  const words = task.split(",")[0].split(/\s+/).slice(0, 7).join(" ").replace(/[.;]+$/, "");
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return fullTalkPlan({ kind: "todo", project: project?.name ?? "", label, prompt: task });
}

// "run the billing emails one with Codex": a saved to-do a word of whose title
// the sentence says.
function demoSavedTodo(lower: string) {
  return demoWaitingTodos().find((t) =>
    todoTitle(t.text)
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 4)
      .some((w) => lower.includes(w)),
  );
}

// The sample Mac sorts a sentence by the words in it, with no AI behind it:
// a project it names, "copy" or "worktree", an agent it names, a time, or a
// service or action of the project.
function demoPlan(text: string, projects: TalkProjectOption[], agents: TalkAgentOption[]): TalkReply {
  const said = text.trim();
  const lower = said.toLowerCase();
  if (!said) return { ok: false, error: "Say or type what to do first.", unsupported: false };
  if (lower.includes("delete")) {
    return {
      ok: false,
      error: "A plan can't delete projects.",
      unsupported: true,
    };
  }
  const named = projects.find((p) => lower.includes(p.name.toLowerCase()) || lower.includes(p.label.toLowerCase()));
  const todo = demoTodo(said, lower, named);
  if (todo) return { ok: true, plan: todo, candidates: [], tabs: [] };
  const saved = /^run\b/.test(lower) && /\bone\b|\bto-?do\b/.test(lower) ? demoSavedTodo(lower) : undefined;
  if (saved) {
    const agent = agents.find((a) => lower.includes(a.id))?.id ?? agents[0]?.id ?? "claude";
    return { ok: true, plan: fullTalkPlan({ project: saved.project, agent, prompt: saved.text, todo: saved.id }), candidates: [], tabs: [] };
  }
  const steps = named ? demoSteps(lower, named) : null;
  if (steps) return { ok: true, plan: steps, candidates: [], tabs: [] };
  const where: TalkPlace = lower.includes("worktree")
    ? "worktree"
    : lower.includes("duplicate") || lower.includes("copy")
      ? "copy"
      : "here";
  const agent = agents.find((a) => lower.includes(a.id))?.id ?? agents[0]?.id ?? "claude";
  return {
    ok: true,
    plan: fullTalkPlan({
      project: named?.name ?? "",
      where,
      agent,
      prompt: said,
      label: where === "here" ? "" : "talk",
      ...demoTiming(lower),
    }),
    candidates: named
      ? []
      : projects
          .filter((p) => !p.parent)
          .slice(0, 2)
          .map((p) => p.name),
    tabs: [],
  };
}

export const talkCommands: CommandMap = {
  talk_plan: ({ text, projects, agents }) =>
    demoPlan(String(text ?? ""), (projects ?? []) as TalkProjectOption[], (agents ?? []) as TalkAgentOption[]),
};
