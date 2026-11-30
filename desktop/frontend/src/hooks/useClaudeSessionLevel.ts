import { useEffect } from "react";
import { ClaudeSessionState } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { claudeModelName, claudeModelValue, claudeUltracodeMark } from "../claudeReadback";
import type { AgentSessionRef } from "../agentSession";
import {
  captureInteractivePaneLog,
  interactivePaneOutputAt,
} from "../components/InteractivePane";
import {
  agentModelEffortAt,
  agentModelModelAt,
  mergeAgentModelPick,
  setAgentModelName,
} from "../store/agentModelPicks";

// How often the session's own account of its model and level is consulted: what
// it said live (its status line, its start) and its transcript. Everything the
// pane can say is an event — a banner at startup, a line when it changes, a
// chip that fades — so an hour into a session nobody re-levelled through lpm,
// or right after lpm restarts, the pane says nothing at all and this is the
// only source left. It runs on a lazy cadence, only after the pane has printed
// something new, and at once when the session reports news to this Mac.
const POLL_MS = 10000;

// The app's word that a session reported its model or level (claude_live_model.rs).
const LIVE_EVENT = "claude-live-model";

type SessionReading = NonNullable<Awaited<ReturnType<typeof ClaudeSessionState>>>;

/** Fold the session's reading into what lpm knows about the terminal. Each half
 *  lands only when it is newer than what is already known, so a transcript
 *  record from before a switch can't undo the switch. */
export function applySessionReading(terminalId: string, state: SessionReading, ultracodeShown: () => boolean) {
  const model = claudeModelValue(state.model);
  // An app from before the model had a stamp of its own sends only the level's.
  const modelAt = state.modelAt ?? state.at ?? 0;
  const effortAt = state.at ?? 0;
  const takeModel = model !== "" && modelAt >= agentModelModelAt(terminalId);
  const takeEffort = state.effort !== "" && effortAt > agentModelEffortAt(terminalId);
  if (takeModel) {
    setAgentModelName(terminalId, model, claudeModelName(state.model));
    mergeAgentModelPick(terminalId, { model }, modelAt);
  }
  if (takeEffort) {
    // Ultracode is reported as the level it runs at, so a reading of "xhigh" is
    // not evidence that the session left ultracode — the label on the pane's
    // composer is.
    const effort = state.effort === "xhigh" && ultracodeShown() ? "ultracode" : state.effort;
    mergeAgentModelPick(terminalId, { effort }, effortAt);
  }
}

/** Keep a Claude terminal's model and level current from what the session
 *  reports about itself. Inert for anything else — a Codex tab keeps its status
 *  line. */
export function useClaudeSessionLevel({
  terminalId,
  projectName,
  session,
}: {
  terminalId: string;
  projectName: string;
  session: AgentSessionRef | null;
}) {
  const sessionId = session?.provider === "claude" ? session.sessionId : "";
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let inFlight = false;
    let again = false;
    let seen = -1;
    const read = async (news = false) => {
      const at = interactivePaneOutputAt(terminalId);
      if (inFlight) {
        again ||= news;
        return;
      }
      if (!news && at === seen) return;
      inFlight = true;
      try {
        const state = await ClaudeSessionState(projectName, sessionId);
        if (cancelled) return;
        seen = at;
        if (state) {
          applySessionReading(terminalId, state, () =>
            claudeUltracodeMark(captureInteractivePaneLog(terminalId, 0)),
          );
        }
      } catch {
        // A transcript that can't be read — a pinned account whose directory
        // moved, a session started before lpm knew its id — leaves the pane as
        // the only source, which is where this started.
        seen = at;
      } finally {
        inFlight = false;
      }
      if (again && !cancelled) {
        again = false;
        void read(true);
      }
    };
    void read();
    const timer = setInterval(() => void read(), POLL_MS);
    const off = EventsOn(LIVE_EVENT, (news: { sessionId?: string } | null) => {
      if (news?.sessionId === sessionId) void read(true);
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      off?.();
    };
  }, [projectName, sessionId, terminalId]);
}
