import { useCallback, useEffect, useState } from "react";
import { AgentLastAnswer, GitFileLineCounts } from "../../../bridge/commands";
import { useAppStore } from "../../store/app";
import { useTerminalTargets } from "../../store/terminalTargets";
import type { FileLines } from "../../todoResult";
import { readTodoTabRef, type Todo } from "../../todos";

export interface TodoResult {
  // Where it ran: its project, or the copy made for it. Null once that's gone.
  place: { name: string; root: string } | null;
  // Undefined while being read; null when there's none to show.
  answer: string | null | undefined;
  files: FileLines[] | null | undefined;
  reloadFiles: () => void;
}

// What a finished to-do's run left: its agent's last answer, read from the
// session of the tab it ran in while this window has that tab, and the files
// left changed where it ran. Each is read once, when the card shows.
export function useTodoResult(todo: Todo): TodoResult {
  const ref = readTodoTabRef(todo.tab);
  const name = ref?.project ?? todo.project;
  const root = useAppStore((s) => s.projects.find((p) => p.name === name)?.root ?? null);
  const chat = useTerminalTargets((s) => (ref ? s.byProject[ref.project]?.find((t) => t.id === ref.tab)?.chat : null));
  const provider = chat?.provider;
  const sessionId = chat?.sessionId;

  const [answer, setAnswer] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!provider || !sessionId) {
      setAnswer(null);
      return;
    }
    let live = true;
    setAnswer(undefined);
    AgentLastAnswer(name, provider, sessionId).then(
      (text) => live && setAnswer(text?.trim() ? text : null),
      () => live && setAnswer(null),
    );
    return () => {
      live = false;
    };
  }, [name, provider, sessionId]);

  const [files, setFiles] = useState<FileLines[] | null | undefined>(undefined);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (!root) {
      setFiles(null);
      return;
    }
    let live = true;
    (GitFileLineCounts(root) as Promise<FileLines[]>).then(
      (list) => live && setFiles(Array.isArray(list) ? list : null),
      () => live && setFiles(null),
    );
    return () => {
      live = false;
    };
  }, [root, reads]);
  const reloadFiles = useCallback(() => setReads((n) => n + 1), []);

  return { place: root ? { name, root } : null, answer, files, reloadFiles };
}
