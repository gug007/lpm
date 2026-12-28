import {
  claudeSwitchCommand,
  switchEfforts,
  switchModels,
  ULTRACODE,
  ULTRACODE_OFF,
  type ModelPick,
} from "./agentModelSwitch";
import { claudeSaidLast } from "./claudeReadback";
import { captureInteractivePaneLog } from "./components/InteractivePane";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { heldFromTab } from "./conversation/heldFromAgent";
import { openPanelEsc } from "./conversation/heldFromPanel";
import { listPhrase } from "./cronDescribe";
import { applyClaude } from "./hooks/claudeModelSwitch";
import { whileSwitching } from "./hooks/modelSwitchLock";
import { waitFor } from "./hooks/modelSwitchRun";
import { tabNames } from "./hooks/useTabNames";
import { toast } from "./notifications/toast";
import type { ToastId } from "./notifications/types";
import { plural } from "./projectArchive";
import { useAppStore } from "./store/app";
import { useProjectClaudeTabs } from "./store/projectClaudeTabs";
import { sendToTerminal } from "./store/terminalTargets";
import { useTerminalTitles } from "./store/terminalTitles";

export interface SessionTab {
  projectName: string;
  id: string;
}

/** What to do in every ticked session: a model, a level, Ultracode, or any of
 *  them together ("" keeps what the session runs), or one command typed into each. */
export type SessionChange =
  | { kind: "pick"; pick: ModelPick; ultracode: string }
  | { kind: "command"; text: string };

/** The commands a change types into each session, in the order they go. */
export function changeCommands(change: SessionChange): string[] {
  if (change.kind === "command") return change.text.trim() ? [change.text.trim()] : [];
  const { model, effort } = change.pick;
  return [
    model && claudeSwitchCommand("model", model),
    effort && claudeSwitchCommand("effort", effort),
    change.ultracode && claudeSwitchCommand("effort", change.ultracode),
  ].filter(Boolean);
}

/** "/effort low" typed for every session is the change picking Low is; null for
 *  any other command. */
export function pickTyped(text: string): SessionChange | null {
  const [, half, value = ""] = /^\/(model|effort)\s+(\S.*)$/.exec(text.trim()) ?? [];
  const pick = (model: string, effort: string, ultracode: string): SessionChange => ({
    kind: "pick",
    pick: { model, effort },
    ultracode,
  });
  if (half === "model" && switchModels("claude", "").some((m) => m.value === value)) return pick(value, "", "");
  if (half !== "effort") return null;
  if (value === ULTRACODE.value || value === ULTRACODE_OFF) return pick("", "", value);
  return switchEfforts("claude", "").some((e) => e.value === value) ? pick("", value, "") : null;
}

// Why a session isn't as asked: it refused, a panel is open over its input, it took
// only some of the pick, Claude never said it took the command, or an earlier switch
// is still running in it.
type Left = "refused" | "panel" | "partly" | "silent" | "busy";

const PANE_LINES = 200;
// Claude prints its line within a second, a turn it is in the middle of included.
const CONFIRM_MS = 3000;
const TRIES = 2;

// A command can get lost on its way into the terminal, and nothing on screen
// then objects. So a session counts as changed only once Claude says so, and one
// that says nothing is asked again: the commands set a value, twice is the same.
async function switchTo(tab: SessionTab, target: ModelPick): Promise<Left | null> {
  const { projectName, id } = tab;
  const rest = { ...target };
  let took = false;
  for (let attempt = 0; rest.model || rest.effort; attempt++) {
    let silent = false;
    const landed = await applyClaude({
      terminalId: id,
      target: { ...rest },
      submit: (text) => sendToTerminal(projectName, id, text),
      screen: () => captureInteractivePaneLog(id, 0),
      confirm: async (half, value) => {
        const said = () => claudeSaidLast(captureInteractivePaneLog(id, PANE_LINES), half, value) || null;
        silent = !(await waitFor(said, CONFIRM_MS));
        return !silent;
      },
    });
    for (const half of ["model", "effort"] as const) {
      if (!landed[half]) continue;
      rest[half] = "";
      took = true;
    }
    if (!rest.model && !rest.effort) break;
    if (silent && attempt + 1 < TRIES) continue;
    if (took) return "partly";
    return silent ? "silent" : "refused";
  }
  return null;
}

async function changeOne(tab: SessionTab, change: SessionChange): Promise<Left | null> {
  const { projectName, id } = tab;
  if (openPanelEsc(id, "claude")) return "panel";
  if (heldFromTab(projectName, id)) return "refused";
  if (change.kind === "command") return sendToTerminal(projectName, id, change.text.trim()) ? null : "refused";
  const { pick, ultracode } = change;
  const done = await whileSwitching(id, "claude", async () => {
    const left = await switchTo(tab, pick);
    if (left) return { left };
    const without = await switchTo(tab, { model: "", effort: ultracode });
    return { left: without && (pick.model || pick.effort) ? "partly" : without };
  });
  return done ? done.left : "busy";
}

const NAMED = 3;

function nameOf({ projectName, id }: SessionTab): string {
  const ids = useProjectClaudeTabs.getState().byProject[projectName]?.ids ?? [id];
  const names = tabNames(useTerminalTitles.getState().byProject[projectName], ids);
  return `${names[ids.indexOf(id)] ?? "Claude"} in ${displayNameForProjectName(projectName, useAppStore.getState().projects)}`;
}

function namesOf(tabs: SessionTab[]): string {
  const rest = tabs.length - NAMED;
  return listPhrase([...tabs.slice(0, NAMED).map(nameOf), ...(rest > 0 ? [`${rest} more`] : [])]);
}

// The notices still up about sessions that were missed: by which change, what it
// was ("" for a pick, else the command) and those sessions.
const missedNotices = new Map<ToastId, { turn: number; about: string; tabs: SessionTab[] }>();
let turns = 0;

// A notice goes once every session it names has taken a later pick, or the same
// command.
function clearMissed(took: SessionTab[], about: string, by: number): void {
  for (const [notice, missed] of missedNotices) {
    if (missed.turn >= by || missed.about !== about) continue;
    missed.tabs = missed.tabs.filter((tab) => !took.some((t) => t.id === tab.id));
    if (missed.tabs.length > 0) continue;
    missedNotices.delete(notice);
    toast.dismiss(notice);
  }
}

// Each press goes to the next session still missing.
function openMissed(notice: ToastId): void {
  const tabs = missedNotices.get(notice)?.tabs;
  const next = tabs?.shift();
  if (!tabs || !next) return;
  tabs.push(next);
  useAppStore.getState().focusProjectTerminal(next.projectName, next.id);
}

/** Makes one change in every session at once, and says how many took it and
 *  which did not. */
export async function changeSessions(tabs: SessionTab[], change: SessionChange): Promise<void> {
  if (tabs.length === 0 || changeCommands(change).length === 0) return;
  const turn = ++turns;
  const sends = change.kind === "command";
  const asked = change.kind === "command" ? (pickTyped(change.text) ?? change) : change;
  const about = asked.kind === "command" ? asked.text.trim() : "";
  const left = await Promise.all(tabs.map((tab) => changeOne(tab, asked).catch((): Left => "refused")));
  const count = left.filter((why) => why === null).length;
  clearMissed(tabs.filter((_, i) => left[i] === null), about, turn);
  if (count === tabs.length) {
    toast.success(`${sends ? "Sent to" : "Changed"} ${plural(count, "session")}`);
    return;
  }
  const lines: Record<Left, string> = {
    refused: sends ? "Not sent to" : "Not changed",
    panel: "Claude has something open in",
    partly: "Changed only in part",
    silent: "Claude didn't confirm it in",
    busy: "Still switching",
  };
  const missed = (Object.keys(lines) as Left[])
    .map((why) => ({ why, those: tabs.filter((_, i) => left[i] === why) }))
    .filter(({ those }) => those.length > 0);
  const named = missed.flatMap(({ those }) => those);
  const said = missed.map(({ why, those }) => `${lines[why]}: ${namesOf(those)}`);
  if (left.includes("panel")) said.push("Close it there, then try again");
  const notice = toast.error(`${sends ? "Sent to" : "Changed"} ${count} of ${plural(tabs.length, "session")}`, {
    description: said.join(". "),
    action: { label: "Open tab", onClick: () => openMissed(notice), staysOpen: named.length > 1 },
  });
  // The same words again are counted on the card that is up.
  const earlier = missedNotices.get(notice)?.tabs.filter((tab) => !named.some((t) => t.id === tab.id)) ?? [];
  missedNotices.set(notice, { turn, about, tabs: [...named, ...earlier] });
}
