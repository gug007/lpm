import { useCallback, useEffect, useState } from "react";
import { GitFileLineCounts, TodoRunFiles } from "../../../bridge/commands";
import { useGitChanged } from "../../hooks/useGitChanged";
import { useAppStore } from "../../store/app";
import type { FileLines, RunFiles } from "../../todoResult";
import { readTodoTabRef, type Todo } from "../../todos";
import { AGENT_TURN_SAVED_EVENT } from "../../types";
import { useTodoAnswer } from "./useTodoAnswer";

export interface TodoResult {
  // Where it ran: its project, or the copy made for it. Null once that's gone.
  place: { name: string; root: string } | null;
  // Undefined while being read; null when there's none to show.
  answer: string | null | undefined;
  files: FileLines[] | null | undefined;
  // What its run changed; null when lpm can't tell.
  run: RunFiles | null;
  reloadFiles: () => void;
}

// A turn's files are saved a moment after it ends, when the card already shows.
const SAVED = [AGENT_TURN_SAVED_EVENT];

type Files = Pick<TodoResult, "files" | "run">;

async function readFiles(root: string, todo: Todo, terminal: string): Promise<Files> {
  const [files, run] = await Promise.all([
    (GitFileLineCounts(root) as Promise<FileLines[]>).catch(() => null),
    // A paired computer on an older lpm can't tell.
    TodoRunFiles(root, todo.session, terminal, todo.beganAt || todo.runAt, todo.endedAt || Date.now()).catch(() => null),
  ]);
  return { files: Array.isArray(files) ? files : null, run: run ?? null };
}

// What a finished to-do's run left: its agent's last answer and the files left
// changed where it ran, with the run's own among them.
export function useTodoResult(todo: Todo, visible: boolean): TodoResult {
  const ref = readTodoTabRef(todo.tab);
  const name = ref?.project ?? todo.project;
  const root = useAppStore((s) => s.projects.find((p) => p.name === name)?.root ?? null);
  const answer = useTodoAnswer(todo);

  const [read, setRead] = useState<Files>({ files: undefined, run: null });
  const [reads, setReads] = useState(0);
  const terminal = ref?.tab ?? "";
  useEffect(() => {
    if (!root) {
      setRead({ files: null, run: null });
      return;
    }
    let live = true;
    void readFiles(root, todo, terminal).then((next) => live && setRead(next));
    return () => {
      live = false;
    };
    // The rest of the to-do says nothing of its files.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, reads, terminal, todo.session, todo.beganAt, todo.runAt, todo.endedAt]);
  const reloadFiles = useCallback(() => setReads((n) => n + 1), []);
  useGitChanged(root ?? "", reloadFiles, visible && root !== null, { events: SAVED, catchUp: false });

  return { place: root ? { name, root } : null, answer, ...read, reloadFiles };
}
