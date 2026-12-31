import { AgentLastAnswer } from "../../bridge/commands";
import type { AgentState } from "../agentStatus";
import { agentChanges, everyAgent } from "../agentToasts";
import { sleep } from "../sleep";
import { useAppStore } from "../store/app";
import { useDictationStore } from "../store/dictation";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { useSettingsStore } from "../store/settings";
import { terminalTarget, useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import { useTTSStore } from "../store/tts";
import { useAutoReadTabs } from "./autoReadTabs";
import { chatReader } from "./chatReading";
import { markdownParts } from "./speechParts";

interface Reply {
  tab: string;
  terminalId: string;
  project: string;
  answer: string;
}

// The transcript can be written a moment after the agent says it's done.
const LATE_MS = 800;
const LATE_TRIES = 3;

const same = (a: string, b: string) => a.trim() === b.trim();

// Each tab's newest answer that needs no reading: the one it had when it was
// picked, or the last one read.
const known = new Map<string, string>();
let waiting: Reply[] = [];

const answerOf = async (project: string, { chat }: TerminalTargetInfo): Promise<string> =>
  (chat && (await AgentLastAnswer(project, chat.provider, chat.sessionId).catch(() => ""))) || "";

const isOn = (tab: string) => useAutoReadTabs.getState().tabs.includes(tab);

// The answer the tab has now came before its next one, which is the first to read.
async function startFromNow(project: string, target: TerminalTargetInfo): Promise<void> {
  const tab = target.historyKey;
  if (known.has(tab)) return;
  known.set(tab, "");
  const answer = await answerOf(project, target);
  if (known.get(tab) === "") known.set(tab, answer);
}

async function finished(project: string, terminalId: string): Promise<void> {
  const target = terminalTarget(terminalId);
  if (!target || !isOn(target.historyKey)) return;
  const tab = target.historyKey;
  let answer = "";
  for (let i = 0; i < LATE_TRIES; i++) {
    if (i > 0) await sleep(LATE_MS);
    answer = await answerOf(project, target);
    if (answer.trim() && !same(answer, known.get(tab) ?? "")) break;
    answer = "";
  }
  if (!answer || !isOn(tab)) return;
  known.set(tab, answer);
  waiting = [...waiting.filter((reply) => reply.tab !== tab), { tab, terminalId, project, answer }];
  next();
}

// One at a time, and never over the reader's own voice: the oldest waiting
// reply starts once nothing is read and nothing is dictated.
function next(): void {
  waiting = waiting.filter((reply) => isOn(reply.tab));
  const { phase } = useDictationStore.getState();
  const dictating = phase !== "idle" && phase !== "error";
  if (waiting.length === 0 || dictating || useTTSStore.getState().status !== "idle") return;
  if (!useSettingsStore.getState().ttsEnabled) {
    waiting = [];
    return;
  }
  const [reply, ...rest] = waiting;
  waiting = rest;
  const { terminalId, project, answer } = reply;
  // On screen, the reply reads itself, so its words are marked as they're heard.
  const shown = chatReader(terminalId)?.newest();
  if (shown && same(shown.markdown, answer)) return shown.read();
  const label = terminalTarget(terminalId)?.label ?? "";
  void useTTSStore.getState().read(markdownParts(answer), null, { projectName: project, terminalId, label });
}

/** Reads each finished turn's answer in the tabs picked for it. The main window
 *  does it for all of them, since it holds every project's tabs; nothing is
 *  watched while no tab is picked. */
export function watchAutoRead(): () => void {
  let stop: (() => void) | null = null;

  const watch = () => {
    const states = new Map<string, AgentState>();
    let seen: unknown[] = [];
    const check = () => {
      const { projects } = useAppStore.getState();
      const { entries } = useGlobalAgentStatus.getState();
      if (projects === seen[0] && entries === seen[1]) return;
      seen = [projects, entries];
      const agents = everyAgent(projects, entries);
      for (const { project, rows } of agents) {
        for (const { state, terminalId } of rows) {
          const target = state === "working" && terminalId ? terminalTarget(terminalId) : null;
          if (target && isOn(target.historyKey)) void startFromNow(project, target);
        }
      }
      for (const { project, row } of agentChanges(states, agents).arrivals) {
        if (row.state === "done" && row.terminalId) void finished(project, row.terminalId);
      }
    };
    check();
    const off = [
      useAppStore.subscribe(check),
      useGlobalAgentStatus.subscribe(check),
      useTTSStore.subscribe((s, prev) => s.status !== prev.status && s.status === "idle" && next()),
      useDictationStore.subscribe((s, prev) => s.phase !== prev.phase && next()),
    ];
    return () => {
      off.forEach((end) => end());
      waiting = [];
      known.clear();
    };
  };

  const follow = () => {
    const any = useAutoReadTabs.getState().tabs.length > 0;
    if (any && !stop) stop = watch();
    else if (!any && stop) {
      stop();
      stop = null;
    }
  };
  follow();
  const unsubscribe = useAutoReadTabs.subscribe((s, prev) => {
    follow();
    for (const tab of prev.tabs) if (!s.tabs.includes(tab)) known.delete(tab);
    for (const tab of s.tabs) if (!prev.tabs.includes(tab)) noteAnswer(tab);
  });
  return () => {
    unsubscribe();
    stop?.();
  };
}

function noteAnswer(tab: string): void {
  for (const [project, targets] of Object.entries(useTerminalTargets.getState().byProject)) {
    const target = targets.find((t) => t.historyKey === tab);
    if (target) return void startFromNow(project, target);
  }
}
