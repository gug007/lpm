import { isoDate } from "./jobsScheduleRules";
import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { updateTodo, type TodoChange } from "./store/todos";
import { dayLabel, pickedDay } from "./todoDay";
import { errorText } from "./todoRun";
import { INBOX, type Todo } from "./todos";

// Changes each to-do on its own, so one that fails leaves the rest changed, then
// says what moved once, with one Undo for all of it.
async function moveAll(todos: Todo[], to: TodoChange, back: (todo: Todo) => TodoChange, where: string): Promise<void> {
  const results = await Promise.allSettled(todos.map((t) => updateTodo(t.id, to)));
  const moved = todos.filter((_, i) => results[i].status === "fulfilled");
  const failed = results.find((r) => r.status === "rejected");
  if (failed) toast.error(`Couldn't move ${plural(todos.length - moved.length, "to-do")}: ${errorText(failed.reason)}`);
  if (moved.length === 0) return;
  const undo = () =>
    Promise.all(moved.map((t) => updateTodo(t.id, back(t)))).catch((e) =>
      toast.error(`Couldn't move ${moved.length === 1 ? "it" : "them"} back: ${errorText(e)}`),
    );
  toast(`Moved ${plural(moved.length, "to-do")} to ${where}`, { action: { label: "Undo", onClick: () => void undo() } });
}

/** Has every to-do still to do wait for `day`, or for none when it's "". */
export async function waitForDay(todos: Todo[], day: string): Promise<void> {
  const changed = todos.filter((t) => t.status === "todo" && pickedDay(t) !== day);
  const later = day > isoDate(new Date());
  const where = later ? dayLabel(day, undefined, "short") : "Up next";
  await moveAll(changed, { nextOn: day }, (t) => ({ nextOn: t.nextOn }), where);
}

/** Files every to-do under `project`, named by `label`; "" is the Inbox. */
export async function fileUnder(todos: Todo[], project: string, label: string): Promise<void> {
  const changed = todos.filter((t) => t.project !== project);
  await moveAll(changed, { project }, (t) => ({ project: t.project }), project ? label : `the ${INBOX}`);
}
