import { Calendar } from "lucide-react";
import { shortAgent } from "./agentHandoff";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { isoDate } from "./jobsScheduleRules";
import { IS_MIRROR_WINDOW } from "./mirror";
import { toast } from "./notifications/toast";
import { projectAllows } from "./projectNotifyGate";
import { namesInShort } from "./namesInShort";
import { quietEnd } from "./quietHours";
import { useAppStore } from "./store/app";
import { getSettings, useSettingsStore } from "./store/settings";
import { openTodosView, useTodos } from "./store/todos";
import { cameToday, heldTodo } from "./todoDay";
import { runTodoAsUsual } from "./todoRun";
import { lastTodoAgent } from "./todoRunChoices";
import { byPlace, INBOX, todoTitle, type Todo } from "./todos";
import { toastProject } from "./toastProject";

const TOAST_ID = "todo-day";
// The day already told of, kept so a restart doesn't tell it twice.
const TOLD_KEY = "lpm.todos.dayTold";

let told = "";

function wasTold(day: string): boolean {
  if (told === day) return true;
  try {
    return localStorage.getItem(TOLD_KEY) === day;
  } catch {
    return false;
  }
}

function markTold(day: string): void {
  told = day;
  try {
    localStorage.setItem(TOLD_KEY, day);
  } catch {
    /* storage can be off */
  }
}

/** The to-dos whose day came today and that still wait, in To do's order, but
 *  for a muted project's. */
function dueToday(now: Date): Todo[] {
  return useTodos
    .getState()
    .items.filter((t) => cameToday(t, now) && (!t.project || projectAllows(toastProject(t.project), true)))
    .sort(byPlace);
}

function tell(due: Todo[], onClose: () => void): void {
  const options = { id: TOAST_ID, icon: Calendar, event: "todoDay" as const, duration: Infinity, onClose };
  if (due.length > 1) {
    toast.info(`${due.length} to-dos are set for today`, {
      ...options,
      description: namesInShort(due.map((t) => todoTitle(t.text))),
      actions: [{ label: "Open To-dos", onClick: () => openTodosView() }],
      actionBelow: true,
    });
    return;
  }
  const [todo] = due;
  const agent = lastTodoAgent();
  const place = todo.project ? displayNameForProjectName(todo.project, useAppStore.getState().projects) : INBOX;
  const open = { label: "Open", onClick: () => openTodosView(todo.id) };
  toast.info(`Set for today: ${todoTitle(todo.text)}`, {
    ...options,
    description: `${place} · To-do`,
    actions: todo.project
      ? [{ label: `Run with ${shortAgent(agent)}`, onClick: () => void runTodoAsUsual(todo, agent) }, open]
      : [open],
    actionBelow: true,
  });
}

/** Tells once, on the first look at lpm on a day, which to-dos were waiting for
 *  it. Quiet hours hold it until they end, and ticking or running the last of
 *  them takes it down. */
export function watchTodoDay(): () => void {
  if (IS_MIRROR_WINDOW) return () => {};
  let shown: string[] = [];
  let timer: number | undefined;

  const closed = () => {
    shown = [];
  };

  const show = (due: Todo[]) => {
    shown = due.map((t) => t.id);
    tell(due, closed);
  };

  // Whether its card still stands, now for the ones that are left.
  const stands = (now: Date): boolean => {
    if (shown.length === 0) return false;
    const left = dueToday(now).filter((t) => shown.includes(t.id));
    if (left.length === 0) toast.dismiss(TOAST_ID);
    else if (left.length < shown.length) show(left);
    return left.length > 0;
  };

  const look = () => {
    window.clearTimeout(timer);
    const now = new Date();
    if (stands(now)) return;
    const day = isoDate(now);
    const { items, rev } = useTodos.getState();
    if (document.hidden || rev < 0 || wasTold(day)) return;
    // The backend marks the ones that came within a minute of midnight.
    if (items.some((t) => heldTodo(t) && t.nextOn <= day)) return;
    const quiet = quietEnd(getSettings().quietHours, now);
    if (quiet) {
      timer = window.setTimeout(look, quiet.getTime() - now.getTime());
      return;
    }
    markTold(day);
    const due = dueToday(now);
    if (due.length > 0) show(due);
  };

  const unsubscribe = [
    useTodos.subscribe((s, prev) => s.items !== prev.items && look()),
    useSettingsStore.subscribe((s, prev) => s.quietHours !== prev.quietHours && look()),
  ];
  document.addEventListener("visibilitychange", look);
  look();
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", look);
    unsubscribe.forEach((stop) => stop());
  };
}
