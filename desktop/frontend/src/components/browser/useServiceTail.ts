import { useEffect, useMemo, useState } from "react";
import { GetServiceLogs } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { useAppStore } from "../../store/app";
import { stripAnsi } from "../terminal/filterLines";

const LINES = 3;
// Enough of the log to hold that many lines with something on them.
const READ = 40;
const READ_CHARS = 8000;

function lastLines(content: string): string[] {
  return stripAnsi(content.slice(-READ_CHARS))
    .split(/\r?\n/)
    .map((line) => line.replace(/^.*\r(?=.)/, "").trimEnd())
    .filter(Boolean)
    .slice(-LINES);
}

/** The last lines a service printed, kept up with its log. The project's view
 *  has its logs sent here while it's on screen, so this only listens. */
export function useServiceTail(projectName: string, service: string): string[] {
  // A log goes by its pane's number, which is its place among those started.
  const pane = useAppStore(
    (s) => s.projects.find((p) => p.name === projectName)?.services?.findIndex((own) => own.name === service) ?? -1,
  );
  const [content, setContent] = useState("");

  useEffect(() => {
    setContent("");
    if (pane < 0) return;
    let told = false;
    const stop = EventsOn("log-update", (update?: { project: string; pane: number; content: string }) => {
      if (update?.project !== projectName || update.pane !== pane) return;
      told = true;
      setContent(update.content);
    });
    GetServiceLogs(projectName, pane, READ).then(
      (log) => !told && setContent(String(log ?? "")),
      () => {},
    );
    return () => {
      told = true;
      stop();
    };
  }, [projectName, pane]);

  return useMemo(() => lastLines(content), [content]);
}
