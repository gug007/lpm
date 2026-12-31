import type { CommandMap } from "../backend";
import { todoTitle } from "../../todos";
import { projects as demoProjects } from "./state";
import { demoWaitingTodos } from "./todos";
import {
  fullTalkPlan,
  type TalkAgentOption,
  type TalkFocus,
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
      steps: [
        {
          do: "action",
          project: project.name,
          services: [],
          action: action.name,
          label: action.label,
          cmd: action.cmd,
          page: action.page,
        },
      ],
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
function demoPlan(text: string, projects: TalkProjectOption[], agents: TalkAgentOption[], focus?: TalkFocus): TalkReply {
  const said = text.trim();
  const lower = said.toLowerCase();
  if (!said) return { ok: false, error: "Say or type what to do first.", unsupported: false };
  if (QUESTION.test(lower)) return demoAnswer(lower);
  const pieces = said.split(THEN).filter((p) => p.trim());
  if (pieces.length > 1) return demoParts(pieces, projects, agents, focus);
  if (lower.includes("delete")) {
    return {
      ok: false,
      error: "A plan can't delete projects.",
      unsupported: true,
    };
  }
  const here = /\b(here|this project)\b/.test(lower) ? projects.find((p) => p.name === focus?.project) : undefined;
  const named =
    projects.find((p) => lower.includes(p.name.toLowerCase()) || lower.includes(p.label.toLowerCase())) ?? here;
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

const QUESTION = /^(what|what's|whats|is|are|which|how many|who)\b|\?$/;
const THEN = /\s*,?\s*\b(?:and then|then)\b\s*/i;

// "what's running?", "what's on my to-do list?", "what are my agents doing?",
// answered from the sample workspace.
function demoAnswer(lower: string): TalkReply {
  if (/to-?dos?|list|next/.test(lower)) {
    const titles = demoWaitingTodos().map((t) => todoTitle(t.text));
    const title = titles.length ? `${titles.length} to-dos waiting.` : "No to-dos.";
    const lines = titles.length ? [`Up next: ${titles.slice(0, 3).join("; ")}.`] : [];
    return { ok: true, answer: { title, lines, say: [title, ...lines].join(" ") } };
  }
  if (/agent|claude|codex|done|working/.test(lower)) {
    const title = "No agent is working.";
    return { ok: true, answer: { title, lines: [], say: title } };
  }
  const running = [...demoProjects.values()].filter((p) => p.running.size > 0);
  const title = running.length ? `${running.length} running.` : "Nothing is running.";
  const lines = running.slice(0, 8).map((p) => `${p.label || p.name}: ${[...p.running].join(", ")}.`);
  return { ok: true, answer: { title, lines, say: [title, ...lines].join(" ") } };
}

// "restart the api, then have Claude fix the test": each piece a plan of its own.
function demoParts(pieces: string[], projects: TalkProjectOption[], agents: TalkAgentOption[], focus?: TalkFocus): TalkReply {
  const parts: TalkPlan[] = [];
  for (const piece of pieces.slice(0, 4)) {
    const one = demoPlan(piece, projects, agents, focus);
    if (!one.ok || !("plan" in one)) return one;
    parts.push({ ...one.plan, candidates: one.candidates });
  }
  return { ok: true, plan: fullTalkPlan({ kind: "parts", parts }), candidates: [], tabs: [] };
}

// "make it a worktree", "use Codex", "on Opus": the plan on screen, changed.
function demoChange(text: string, current: TalkPlan, agents: TalkAgentOption[]): TalkReply {
  const lower = text.toLowerCase();
  const where: TalkPlace | undefined = lower.includes("worktree")
    ? "worktree"
    : /\b(duplicate|copy)\b/.test(lower)
      ? "copy"
      : /\bin the project\b|\bhere\b/.test(lower)
        ? "here"
        : undefined;
  const agent = agents.find((a) => lower.includes(a.id) || lower.includes(a.label.toLowerCase()));
  const model = agent?.models?.find((m) => m.value && lower.includes(m.label.toLowerCase()))?.value;
  const patch: Partial<TalkPlan> = {
    ...(where ? { where, label: where === "here" ? "" : current.label || "talk" } : {}),
    ...(agent ? { agent: agent.id, model: model ?? "", effort: "" } : {}),
  };
  if (!Object.keys(patch).length) return { ok: false, error: "I didn't catch what to change.", unsupported: false };
  if (current.kind === "parts") {
    const parts = (current.parts ?? []).map((p) => (p.kind === "agent" ? { ...p, ...patch } : p));
    return { ok: true, plan: fullTalkPlan({ ...current, parts }), candidates: [], tabs: [] };
  }
  return { ok: true, plan: fullTalkPlan({ ...current, ...patch }), candidates: [], tabs: [] };
}

export const talkCommands: CommandMap = {
  talk_plan: ({ text, projects, agents, focus, current }) => {
    const options = (agents ?? []) as TalkAgentOption[];
    if (current) return demoChange(String(text ?? ""), current as TalkPlan, options);
    return demoPlan(String(text ?? ""), (projects ?? []) as TalkProjectOption[], options, focus as TalkFocus | undefined);
  },
};
