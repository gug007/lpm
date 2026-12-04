import { noticeKind } from "./notices";
import { changedFiles, type ChangedFile } from "./turnEnd";
import type { ConversationItem, NoticeItem, PromptItem, Todo } from "./types";

/** Where a turn the reader stopped had got to: its to-dos, the files it had
 *  edited and what it was about to do, said under the stop. */
export interface StopRecap {
  /** The stop. */
  notice: NoticeItem;
  /** The prompt the turn answered, which undoing goes back to before. */
  prompt?: PromptItem;
  todos?: { done: number; total: number };
  /** The to-do it was on, or the first it hadn't started. */
  next?: string;
  files?: ChangedFile[];
}

const isStop = (item: ConversationItem | undefined): item is NoticeItem =>
  item?.kind === "notice" && noticeKind(item) === "interrupted";

function nextTodo(todos: Todo[]): string | undefined {
  return (todos.find((todo) => todo.state === "active") ?? todos.find((todo) => todo.state === "pending"))?.text;
}

// The recap of a turn that ends in the reader's stop, when it had done
// anything to recap: a to-do list or an edit.
export function stopRecap(turn: ConversationItem[]): StopRecap | undefined {
  const notice = turn.at(-1);
  if (!isStop(notice)) return undefined;
  const plan = turn.findLast((item) => item.kind === "tool" && item.todos !== undefined && item.todos.length > 0);
  const todos = plan?.kind === "tool" ? plan.todos : undefined;
  const files = changedFiles(turn, 1);
  if (!todos && !files) return undefined;
  return {
    notice,
    prompt: turn[0]?.kind === "prompt" ? turn[0] : undefined,
    todos: todos && { done: todos.filter((todo) => todo.state === "done").length, total: todos.length },
    next: todos && nextTodo(todos),
    files,
  };
}

export const sameRecap = (a?: StopRecap, b?: StopRecap) =>
  a === b ||
  (!!a &&
    !!b &&
    a.notice === b.notice &&
    a.prompt === b.prompt &&
    a.next === b.next &&
    JSON.stringify([a.todos, a.files]) === JSON.stringify([b.todos, b.files]));
