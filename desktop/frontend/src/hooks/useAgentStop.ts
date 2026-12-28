import { useEffect, useMemo, useRef, useState } from "react";
import { stopAgent } from "../agentStop";
import { interactivePaneOutputAt } from "../components/InteractivePane";
import { typedMessage } from "../conversation/agentsTray";
import { forgetOwnAnswers, handBackOwnAnswer } from "../conversation/ownAnswer";
import { noteHandedBack, takeBackPrompt } from "../conversation/takeBack";
import { insertComposerText, type ComposerHistoryEntry } from "../store/composerDrafts";

// The agent takes the first Esc as its stop and goes back to its prompt, where Esc
// twice opens Claude's rewind list (two within a second) or Codex's transcript
// (two however far apart). The chat hides that terminal, so the next message
// lands in the list. A stop goes once a turn, then: another only once the first
// has had time to land and the pane still draws, as only a working agent does.
const LANDS_MS = 2500;
const DRAWING_MS = 600;

export interface AgentStop {
  stop: () => void;
  /** A prompt this composer delivered to the agent. */
  sent: (prompt: ComposerHistoryEntry) => void;
  /** One delivered from outside it, which its ↑ brings back too. */
  sentOutside: (prompt: ComposerHistoryEntry) => void;
}

const composers = new Map<string, AgentStop>();
const pressedAt = new Map<string, number>();

/** A prompt delivered to the agent in `terminalId` from outside its input, such
 *  as a sent one edited in its place: a stop hands it back like the input's own. */
export function noteSentPrompt(terminalId: string, prompt: ComposerHistoryEntry): void {
  composers.get(terminalId)?.sentOutside(prompt);
}

/** Stops `agent` in `terminalId` from outside its tab, as the composer's Stop
 *  does: through that composer while it is there. */
export function stopAgentTab(terminalId: string, agent?: string): void {
  const composer = composers.get(terminalId);
  if (composer) return composer.stop();
  const now = performance.now();
  if (now - (pressedAt.get(terminalId) ?? -LANDS_MS) < LANDS_MS) return;
  pressedAt.set(terminalId, now);
  stopAgent(terminalId, agent);
}

/** Stops `agent` in `terminalId`. With `takeBack`, a prompt Claude hands back
 *  as it stops goes to the composer: in the chat its own input isn't seen. */
export function useAgentStop(
  terminalId: string,
  historyKey: string,
  working: boolean,
  takeBack: boolean,
  agent?: string,
  remember?: (prompt: ComposerHistoryEntry) => void,
): AgentStop & { stopping: boolean } {
  // Pressed and not stopped yet, for as long as another press is dropped.
  const [stopping, setStopping] = useState(false);
  const stoppedAt = useRef<number | null>(null);
  const prompt = useRef<ComposerHistoryEntry | null>(null);
  const backToComposer = useRef(takeBack);
  backToComposer.current = takeBack;
  const rememberLatest = useRef(remember);
  rememberLatest.current = remember;

  useEffect(() => {
    if (working) return;
    stoppedAt.current = null;
    prompt.current = null;
    setStopping(false);
  }, [working]);

  useEffect(() => {
    if (!stopping) return;
    const landed = window.setTimeout(() => setStopping(false), LANDS_MS);
    return () => window.clearTimeout(landed);
  }, [stopping]);

  const agentStop = useMemo<AgentStop>(() => {
    const delivered = (sent: ComposerHistoryEntry) => {
      prompt.current = sent;
      stoppedAt.current = null;
      setStopping(false);
      forgetOwnAnswers(terminalId);
      noteHandedBack(terminalId, null);
    };
    return {
      sent: delivered,
      sentOutside: (sent) => {
        delivered(sent);
        rememberLatest.current?.(sent);
      },
      stop: () => {
        const now = performance.now();
        const at = stoppedAt.current;
        if (at !== null && (now - at < LANDS_MS || now - interactivePaneOutputAt(terminalId) > DRAWING_MS)) return;
        stoppedAt.current = now;
        setStopping(true);
        stopAgent(terminalId, agent);
        const sent = prompt.current;
        if (!backToComposer.current || handBackOwnAnswer(terminalId) || !sent) return;
        const stop = () => (prompt.current === sent ? "landing" : prompt.current ? "past" : "landed");
        void takeBackPrompt(terminalId, sent, stop).then((back) => {
          if (!back) return;
          // Claude's box can show it a moment longer, to a Stop pressed right now.
          if (prompt.current === sent) prompt.current = null;
          insertComposerText(terminalId, historyKey, typedMessage(back.text), true, back.images);
          noteHandedBack(terminalId, back.text);
        });
      },
    };
  }, [terminalId, historyKey, agent]);

  useEffect(() => {
    composers.set(terminalId, agentStop);
    return () => {
      if (composers.get(terminalId) === agentStop) composers.delete(terminalId);
    };
  }, [terminalId, agentStop]);

  return useMemo(() => ({ ...agentStop, stopping }), [agentStop, stopping]);
}
