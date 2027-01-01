import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { isoDate } from "../../jobsScheduleRules";
import { heldTodo } from "../../todoDay";
import type { TodoChange } from "../../store/todos";
import { seedTodoRun, todoRunCommands, TOKENIZER_CHAT, TOKENIZER_TODO } from "./todoRuns";
import { byPlace, todoTabRef, UP_NEXT, type Todo, type TodoStatus } from "../../todos";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const RAN_FOR = 6 * 60 * 1000;

function todo(id: string, project: string, text: string, at: number, status: TodoStatus = "todo", agent = "", rank = 0, nextOn = ""): Todo {
  return {
    id,
    project,
    text,
    status,
    agent,
    tab: "",
    session: "",
    ended: "finished",
    createdAt: at,
    updatedAt: at,
    runAt: status === "todo" ? 0 : at + HOUR,
    beganAt: status === "todo" ? 0 : at + HOUR,
    endedAt: status === "todo" ? 0 : at + HOUR + RAN_FOR,
    workedMs: status === "todo" ? 0 : RAN_FOR,
    doneAt: status === "done" ? at + DAY : 0,
    rank,
    nextOn,
    cameUp: "",
  };
}

function setOrder(ids: string[]): void {
  ids.forEach((id, rank) => {
    const t = list().find((x) => x.id === id);
    if (t) t.rank = rank;
  });
}

const orderedIds = () => [...list()].sort(byPlace).map((t) => t.id);

// todos_model.rs's place_new: below the first few waiting overall and below
// its own project's first few, or at the end of a short list.
function placeNew(added: Todo): void {
  const ids = orderedIds();
  const waiting = ids.map((id, i) => ({ i, t: list().find((x) => x.id === id)! })).filter(({ t }) => t.status === "todo" && !heldTodo(t));
  const own = waiting.filter(({ t }) => t.project === added.project);
  const belowAll = waiting.length >= UP_NEXT ? waiting[UP_NEXT - 1].i + 1 : ids.length;
  const belowOwn = own.length >= UP_NEXT ? own[UP_NEXT - 1].i + 1 : 0;
  ids.splice(Math.max(belowAll, belowOwn), 0, added.id);
  list().push(added);
  setOrder(ids);
}

// todos_day.rs's bring_up_due: a to-do whose day has come goes to the top, and
// the ones still waiting for theirs stay last, soonest first.
function bringUpDue(): void {
  const today = isoDate(new Date());
  const group = (t: Todo) => (!heldTodo(t) ? 1 : t.nextOn <= today ? 0 : 2);
  const day = (t: Todo) => (heldTodo(t) ? t.nextOn : "");
  const sorted = [...list()].sort(byPlace).sort((a, b) => group(a) - group(b) || day(a).localeCompare(day(b)));
  setOrder(sorted.map((t) => t.id));
  for (const t of sorted.filter((t) => group(t) === 0)) {
    t.nextOn = "";
    t.cameUp = today;
  }
}

function seed(): Todo[] {
  const now = Date.now();
  seedTodoRun(now - 6 * DAY + HOUR);
  return [
    todo("t1", "saas-app", "Add CSV export to invoices\nExport button on Invoices: one row per line item, respecting the date filter.", now - 2 * DAY, "review", "codex"),
    todo("t2", "saas-app", "Add retries to the Stripe webhook handler\nCalls fail when Postgres is busy. Retry 3 times with backoff, and add a test.", now - 3 * HOUR, "todo", "", 0),
    todo("t3", "saas-app", "Move billing emails to the queue\nSend receipts and dunning emails from the jobs queue, not the request.", now - 5 * DAY, "todo", "", 3),
    todo("t4", "auth-service", "Rate-limit /login by IP and email\nTen tries per 15 minutes, then answer 429 with Retry-After.", now - DAY, "todo", "", 1),
    todo("t5", "auth-service", "Rotate refresh tokens on every use", now - 3 * DAY, "todo", "", 4),
    todo("t6", "docs-site", "Add a dark-mode screenshot to Getting started", now - 9 * DAY, "todo", "", 5),
    todo("t9", "docs-site", "Turn off the holiday banner\nRemove it from the header and the footer, then delete the images.", now - 4 * DAY, "todo", "", 6, isoDate(new Date(now + 18 * DAY))),
    todo("t7", "", "Try Postgres 18 async I/O on staging\nMeasure query latency before and after.", now - 2 * HOUR, "todo", "", 2),
    { ...todo("t8", "ml-pipeline", TOKENIZER_TODO, now - 6 * DAY, "done", "claude"), tab: "ml-pipeline|gone", session: TOKENIZER_CHAT },
    todo("t11", "saas-app", "Read plan prices from Stripe\nThe Plans page had them written in.", now - 10 * DAY, "done", "claude"),
    todo("t12", "docs-site", "Write the quick start", now - 16 * DAY, "done", "codex"),
    todo("t10", "docs-site", "Regenerate the API reference docs from the current routes\nThe routes moved to header auth and gained webhooks. Bring every API page up to date.", now - DAY, "review", "claude"),
  ];
}

let items: Todo[] | null = null;
let rev = 0;
const list = () => (items ??= seed());

// The sample's to-dos waiting to be done, for its Talk to match a sentence against.
export function demoWaitingTodos(): Todo[] {
  return list().filter((t) => t.status === "todo").sort(byPlace);
}

// Every window hears the whole list after a change, as todos.rs sends it.
function changed<T>(answer: () => T): T {
  bringUpDue();
  rev += 1;
  emitEvent("todos-changed", { rev, items: structuredClone(list()) });
  return answer();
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

// The review to-do each project's seeded agent tab ran, which takes that tab
// once the project reopens it, as a run's new tab does on the Mac.
const RAN_IN_SEEDED_TAB: Record<string, string> = { "docs-site": "t10" };

export function attachSeededTodoTab(project: string, terminalId: string, session: string): void {
  const t = list().find((x) => x.id === RAN_IN_SEEDED_TAB[project]);
  const tab = todoTabRef(project, terminalId);
  if (!t || t.status !== "review" || t.tab === tab) return;
  t.tab = tab;
  t.session = session;
  t.endedAt = Date.now();
  changed(() => null);
}

// The sample Mac keeps its to-dos for the visit, with todos_model.rs's rules
// for what each change does.
export const todoCommands: CommandMap = {
  ...todoRunCommands,
  todos_list: () => ({ rev, items: structuredClone(list()) }),
  todo_add: ({ project, text, nextOn }) => {
    const added = todo(`t${Date.now()}`, String(project ?? "").trim(), cleanText(text), Date.now(), "todo", "", 0, String(nextOn ?? ""));
    placeNew(added);
    return changed(() => structuredClone(added));
  },
  todo_update: ({ id, change }) => {
    const t = find(id);
    const c = (change ?? {}) as TodoChange;
    const now = Date.now();
    if (c.text !== undefined) t.text = cleanText(c.text);
    if (c.project !== undefined) t.project = String(c.project).trim();
    if (c.agent !== undefined) t.agent = c.agent;
    const letsGo = c.tab === "" && c.status === undefined;
    if (c.tab !== undefined && (!letsGo || t.status === "todo")) t.tab = c.tab;
    if (c.nextOn !== undefined) {
      t.nextOn = c.nextOn;
      t.cameUp = "";
    }
    if (c.status !== undefined) {
      if (c.status === "running" && !t.project) throw new Error("Pick a project for this to-do before running it.");
      const was = t.status;
      if (c.status === "running" && was !== "running") {
        if (!c.goesOn || !t.beganAt) Object.assign(t, { beganAt: now, session: "", workedMs: 0 });
        Object.assign(t, { runAt: now, nextOn: "", ended: "finished", endedAt: 0 });
      } else if (c.status === "todo") {
        Object.assign(t, { tab: "", session: "", ended: "finished", beganAt: 0, endedAt: 0, workedMs: 0 });
      } else if ((c.status === "review" || c.status === "done") && was === "running") {
        Object.assign(t, { ended: c.ended ?? "finished", endedAt: now, workedMs: t.workedMs + now - t.runAt });
      } else if (c.status === "done" && was === "todo") t.tab = "";
      t.doneAt = c.status === "done" ? now : 0;
      t.status = c.status;
    }
    if (c.session !== undefined) t.session = c.session;
    t.updatedAt = now;
    return changed(() => structuredClone(t));
  },
  todo_move: ({ id, before, after }) => {
    find(id);
    const ids = orderedIds().filter((x) => x !== id);
    const anchor = (x: unknown) => {
      const at = ids.indexOf(String(x));
      if (at < 0) throw new Error("That to-do is gone.");
      return at;
    };
    const at = before ? anchor(before) : after ? anchor(after) + 1 : ids.length;
    ids.splice(at, 0, String(id));
    setOrder(ids);
    return changed(() => ({ rev, items: structuredClone(list()) }));
  },
  todos_put_back: ({ todos, order }) => {
    const was = (order ?? []) as string[];
    const back = ((todos ?? []) as Todo[]).filter((t) => !list().some((x) => x.id === t.id));
    const ids = orderedIds();
    for (const t of [...back].sort((a, b) => was.indexOf(b.id) - was.indexOf(a.id))) {
      const at = was.indexOf(t.id);
      const next = at < 0 ? undefined : was.slice(at + 1).find((id) => ids.includes(id));
      const prev = at < 0 ? undefined : was.slice(0, at).findLast((id) => ids.includes(id));
      ids.splice(next ? ids.indexOf(next) : prev ? ids.indexOf(prev) + 1 : 0, 0, t.id);
    }
    items = [...list(), ...structuredClone(back)];
    setOrder(ids);
    return changed(() => ({ rev, items: structuredClone(list()) }));
  },
  todo_remove: ({ id }) => {
    find(id);
    items = list().filter((t) => t.id !== id);
    return changed(() => null);
  },
};
