import type { CommandMap } from "../backend";
import type { Todo, TodoStatus } from "../../todos";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function todo(id: string, project: string, text: string, at: number, status: TodoStatus = "todo", agent = ""): Todo {
  return {
    id,
    project,
    text,
    status,
    agent,
    tab: "",
    createdAt: at,
    updatedAt: at,
    runAt: status === "todo" ? 0 : at + HOUR,
    doneAt: status === "done" ? at + DAY : 0,
  };
}

function seed(): Todo[] {
  const now = Date.now();
  return [
    todo("t1", "saas-app", "Add CSV export to invoices\nExport button on Invoices: one row per line item, respecting the date filter.", now - 2 * DAY, "review", "codex"),
    todo("t2", "saas-app", "Add retries to the Stripe webhook handler\nCalls fail when Postgres is busy. Retry 3 times with backoff, and add a test.", now - 3 * HOUR),
    todo("t3", "saas-app", "Move billing emails to the queue\nSend receipts and dunning emails from the jobs queue, not the request.", now - 5 * DAY),
    todo("t4", "auth-service", "Rate-limit /login by IP and email\nTen tries per 15 minutes, then answer 429 with Retry-After.", now - DAY),
    todo("t5", "auth-service", "Rotate refresh tokens on every use", now - 3 * DAY),
    todo("t6", "docs-site", "Add a dark-mode screenshot to Getting started", now - 9 * DAY),
    todo("t7", "", "Try Postgres 18 async I/O on staging\nMeasure query latency before and after.", now - 2 * HOUR),
    todo("t8", "ml-pipeline", "Cache the tokenizer between runs", now - 6 * DAY, "done", "claude"),
  ];
}

let items: Todo[] | null = null;
const list = () => (items ??= seed());

// The sample's to-dos waiting to be done, for its Talk to match a sentence against.
export function demoWaitingTodos(): Todo[] {
  return list().filter((t) => t.status === "todo");
}

function find(id: unknown): Todo {
  const found = list().find((t) => t.id === id);
  if (!found) throw new Error("That to-do is gone.");
  return found;
}

function cleanText(text: unknown): string {
  const clean = String(text ?? "").trim();
  if (!clean) throw new Error("Write what you want done first.");
  return clean;
}

// The sample Mac keeps its to-dos for the visit, with todos_model.rs's rules
// for what each change does.
export const todoCommands: CommandMap = {
  todos_list: () => ({ rev: 0, items: structuredClone(list()) }),
  todo_add: ({ project, text }) => {
    const added = todo(`t${Date.now()}`, String(project ?? "").trim(), cleanText(text), Date.now());
    list().push(added);
    return structuredClone(added);
  },
  todo_update: ({ id, change }) => {
    const t = find(id);
    const c = (change ?? {}) as Partial<Todo>;
    const now = Date.now();
    if (c.text !== undefined) t.text = cleanText(c.text);
    if (c.project !== undefined) t.project = String(c.project).trim();
    if (c.agent !== undefined) t.agent = c.agent;
    if (c.tab !== undefined) t.tab = c.tab;
    if (c.status !== undefined) {
      if (c.status === "running" && !t.project) throw new Error("Pick a project for this to-do before running it.");
      if (c.status === "running" && t.status !== "running") t.runAt = now;
      if (c.status === "todo" || c.status === "done") t.tab = "";
      t.doneAt = c.status === "done" ? now : 0;
      t.status = c.status;
    }
    t.updatedAt = now;
    return structuredClone(t);
  },
  todo_remove: ({ id }) => {
    find(id);
    items = list().filter((t) => t.id !== id);
    return null;
  },
};
