import { useEffect, useRef, type RefObject } from "react";
import { interactiveSessions } from "../components/InteractivePane";
import { placeCaretAtEnd } from "../components/composerEditor";
import { openedToReply } from "../store/composerDrafts";

// How long the input must sit untouched before focus leaves it: keys still on
// their way in would land in the agent's question instead, where ↵ picks the
// highlighted answer.
const TYPING_PAUSE_MS = 800;

function terminalHasFocus(terminalId: string): boolean {
  const el = interactiveSessions.get(terminalId)?.term.element;
  return !!el && el.contains(document.activeElement);
}

interface AgentAskFocusOptions {
  terminalId: string;
  asking: boolean;
  shown: boolean;
  // The input holds a message being written: a ↵ meant to send it would pick
  // the agent's highlighted answer, so focus stays.
  drafting: boolean;
  input: RefObject<HTMLElement | null>;
  focusTerminal: () => void;
}

// While the agent asks, the arrow keys and ↵ that answer it belong to the
// terminal, so focus moves there from the message input; once it moves on,
// focus comes back to the input for the next message.
export function useAgentAskFocus({ terminalId, asking, shown, drafting, input, focusTerminal }: AgentAskFocusOptions) {
  const lastKeyAt = useRef(0);
  const draftingRef = useRef(drafting);
  draftingRef.current = drafting;
  const focusTerminalRef = useRef(focusTerminal);
  focusTerminalRef.current = focusTerminal;

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const note = () => {
      lastKeyAt.current = Date.now();
    };
    el.addEventListener("keydown", note, true);
    return () => el.removeEventListener("keydown", note, true);
  }, [input]);

  const active = asking && shown;
  const wasActive = useRef(false);
  useEffect(() => {
    const was = wasActive.current;
    wasActive.current = active;
    if (active && openedToReply(terminalId)) return;
    if (active) {
      let timer: number | undefined;
      const handOff = () => {
        if (draftingRef.current || !input.current?.contains(document.activeElement)) return;
        const wait = lastKeyAt.current + TYPING_PAUSE_MS - Date.now();
        if (wait > 0) timer = window.setTimeout(handOff, wait);
        else focusTerminalRef.current();
      };
      handOff();
      return () => window.clearTimeout(timer);
    }
    const el = input.current;
    if (was && shown && el && terminalHasFocus(terminalId)) {
      el.focus();
      placeCaretAtEnd(el);
    }
  }, [active]);
}
