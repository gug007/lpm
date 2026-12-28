import { useEffect, useState } from "react";
import { ClaudeSessionState } from "../../bridge/commands";
import { ULTRACODE, type ModelPick } from "../agentModelSwitch";
import { claudeModelValue, claudePaneLevel, claudeShownModel, claudeUltracodeOn } from "../claudeReadback";
import { captureInteractivePaneLog } from "../components/InteractivePane";
import { agentModelEffortAt, agentModelModelAt, agentModelPick } from "../store/agentModelPicks";
import { claudeSwitched, type Said } from "../store/claudeLevelSet";
import type { ProjectSessions } from "../store/sessionModelQuestion";
import { terminalTarget } from "../store/terminalTargets";

/** What a Claude session runs. Its level and Ultracode are apart: Claude keeps
 *  either through a change of the other. "" is unknown. */
export interface SessionRun {
  model: string;
  level: string;
  ultracode: boolean;
}

const UNKNOWN: SessionRun = { model: "", level: "", ultracode: false };
const PANE_LINES = 200;
// The composer stamps what it reads off the pane a moment after the session
// itself reported it, so its word is newer only by more than that.
const COMPOSER_LAG_MS = 5000;

const isLevel = (value: string) => value !== "" && !value.startsWith(ULTRACODE.value);

function latest(said: (Said | undefined)[]): string {
  return said.reduce<Said>((last, s) => (s?.value && s.at > last.at ? s : last), { value: "", at: -1 }).value;
}

function composerSays(id: string, half: keyof ModelPick): Said {
  const value = agentModelPick(id)[half];
  const at = half === "model" ? agentModelModelAt(id) : agentModelEffortAt(id);
  return { value: half === "effort" && !isLevel(value) ? "" : value, at: Math.max(0, at - COMPOSER_LAG_MS) };
}

// The session's own account, what lpm switched it to and what its composer
// shows, whichever is the newest. The pane alone comes last: a resumed session
// prints its old conversation again, "Set effort level to…" included, while it
// runs at the level it was started with.
async function readRun(projectName: string, id: string): Promise<SessionRun> {
  const session = terminalTarget(id)?.chat;
  const state =
    session?.provider === "claude"
      ? await ClaudeSessionState(projectName, session.sessionId).catch(() => null)
      : null;
  const recent = captureInteractivePaneLog(id, PANE_LINES);
  const model = latest([
    { value: claudeModelValue(state?.model ?? ""), at: state?.modelAt ?? state?.at ?? 0 },
    claudeSwitched(id, "model"),
    composerSays(id, "model"),
  ]);
  const level = latest([
    { value: isLevel(state?.effort ?? "") ? state!.effort : "", at: state?.at ?? 0 },
    claudeSwitched(id, "effort"),
    composerSays(id, "effort"),
  ]);
  return {
    model: model || (claudeShownModel(recent)?.model ?? ""),
    level: level || claudePaneLevel(recent),
    ultracode: claudeUltracodeOn(captureInteractivePaneLog(id, 0), recent),
  };
}

/** Reads every listed session as the list opens. */
export function useSessionRuns(asked: ProjectSessions[]): (id: string) => SessionRun {
  const [runs, setRuns] = useState<Record<string, SessionRun>>({});

  useEffect(() => {
    let gone = false;
    for (const { projectName, ids } of asked) {
      for (const id of ids) {
        void readRun(projectName, id).then((run) => {
          if (!gone) setRuns((was) => ({ ...was, [id]: run }));
        });
      }
    }
    return () => {
      gone = true;
    };
  }, [asked]);

  return (id) => runs[id] ?? UNKNOWN;
}
