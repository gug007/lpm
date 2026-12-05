import { useEffect, useMemo, useRef } from "react";
import { stopAgent } from "../agentStop";
import { interactivePaneOutputAt } from "../components/InteractivePane";
import { takeBackPrompt } from "../conversation/takeBack";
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
}

/** Stops the agent in `terminalId`. With `takeBack`, a prompt Claude hands back
 *  as it stops goes to the composer: in the chat its own input isn't seen. */
export function useAgentStop(terminalId: string, historyKey: string, working: boolean, takeBack: boolean): AgentStop {
  const stoppedAt = useRef<number | null>(null);
  const prompt = useRef<ComposerHistoryEntry | null>(null);
  const backToComposer = useRef(takeBack);
  backToComposer.current = takeBack;

  useEffect(() => {
    if (working) return;
    stoppedAt.current = null;
    prompt.current = null;
  }, [working]);

  return useMemo(
    () => ({
      sent: (sent) => {
        prompt.current = sent;
        stoppedAt.current = null;
      },
      stop: () => {
        const now = performance.now();
        const at = stoppedAt.current;
        if (at !== null && (now - at < LANDS_MS || now - interactivePaneOutputAt(terminalId) > DRAWING_MS)) return;
        stoppedAt.current = now;
        stopAgent(terminalId);
        const sent = prompt.current;
        if (!sent || !backToComposer.current) return;
        void takeBackPrompt(terminalId, sent).then((back) => {
          if (back) insertComposerText(terminalId, historyKey, back.text, true, back.images);
        });
      },
    }),
    [terminalId, historyKey],
  );
}
