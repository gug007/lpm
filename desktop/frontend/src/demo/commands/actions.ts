import type { CommandMap } from "../backend";
import type { ActionDone } from "../../hooks/actionRunCapture";
import type { SeedAction } from "../seed/types";
import { failedOnlyDone, TEST_RESULTS } from "../seed/sample/testResults";
import { emitEvent } from "../ipc";
import { lineText } from "../ansi";
import { RUN_STOPPED_ERROR } from "../../components/project-detail/runCardPlacement";
import { project, record } from "./state";

const DEFAULT_MS = 900;

// A menu child is found by its path, `deploy:production`.
function find(actions: SeedAction[] | undefined, path: string): SeedAction | undefined {
  const [head, ...rest] = path.split(":");
  const hit = actions?.find((a) => a.name === head);
  return rest.length ? find(hit?.children, rest.join(":")) : hit;
}

// Looks the action up and notes the run, which leaves no other trace.
function start(projectName: unknown, actionName: unknown): SeedAction | undefined {
  record("action", String(projectName), String(actionName));
  return find(project(String(projectName))?.actions, String(actionName));
}

// Plays the action's output on its own clock and settles when the last line
// lands.
function play(action: SeedAction | undefined, onLine: (line: string) => void, timers: number[] = []): Promise<void> {
  const lines = action?.output ?? [{ text: "done", at: DEFAULT_MS / 2 }];
  const end = Math.max(action?.durationMs ?? DEFAULT_MS, ...lines.map((l) => l.at));
  for (const line of lines) timers.push(window.setTimeout(() => onLine(lineText(line)), line.at));
  return new Promise((resolve) => timers.push(window.setTimeout(resolve, end + 50)));
}

// The timers of the runs a card shows, by run id, so Stop can end one.
const going = new Map<string, number[]>();

function playInCard(action: SeedAction | undefined, runId: unknown, done: ActionDone) {
  const timers: number[] = [];
  going.set(String(runId), timers);
  void play(action, (line) => emitEvent("action-output", { runId, line }), timers).then(() => {
    going.delete(String(runId));
    emitEvent("action-done", { runId, ...done });
  });
}

function page(projectName: unknown, actionName: unknown, otherwise: string) {
  const seeded = find(project(String(projectName))?.actions, String(actionName))?.page;
  return seeded
    ? { refresh: 0, html: seeded.html, data: seeded.data, updatedAt: Date.now() }
    : { refresh: 0, data: null, updatedAt: Date.now(), error: otherwise };
}

export const actionCommands: CommandMap = {
  run_action: ({ projectName, actionName, runId, failedOnly }) => {
    const action = start(projectName, actionName);
    const tested = TEST_RESULTS[String(projectName)]?.[String(actionName)];
    const again = failedOnly ? tested?.failedOnly : undefined;
    const played = again && action ? { ...action, output: again, durationMs: undefined } : action;
    if (!played?.output?.[0]?.text.startsWith("$ ")) {
      emitEvent("action-output", { runId, line: `$ ${failedOnly ?? action?.cmd ?? actionName}` });
    }
    const done = tested?.done ?? { success: true };
    playInCard(played, runId, again ? failedOnlyDone(done) : done);
    return null;
  },
  run_action_background: ({ projectName, actionName, runId }) =>
    play(start(projectName, actionName), (line) => emitEvent("action-bg-output", { runId, line })).then(
      () => null,
    ),
  run_command: ({ cmd, runId }) => {
    emitEvent("action-output", { runId, line: `$ ${cmd}` });
    playInCard(undefined, runId, { success: true });
    return null;
  },
  stop_command: ({ runId }) => {
    const timers = going.get(String(runId));
    if (!timers) return null;
    going.delete(String(runId));
    timers.forEach((timer) => clearTimeout(timer));
    emitEvent("action-done", { runId, success: false, error: RUN_STOPPED_ERROR });
    return null;
  },
  // A seeded page shows with the data its command would print; any other
  // page's commands would run on a real Mac, so the sample says so instead.
  action_popup: ({ projectName, actionName }) =>
    page(projectName, actionName, "Popups run their commands on your own Mac."),
  action_app: ({ projectName, actionName }) =>
    page(projectName, actionName, "Apps run their commands on your own Mac."),
};
