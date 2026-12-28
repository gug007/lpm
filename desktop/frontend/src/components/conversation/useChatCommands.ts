import { useCallback, useEffect, useRef, useState } from "react";
import { registerChatCommands } from "../../conversation/chatCommands";
import { driving } from "../../conversation/driving";
import { readStatus } from "../../conversation/readStatus";
import type { PromptItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import type { StatusView } from "./ConversationStatus";

interface ChatCommandsTab {
  terminalId: string;
  /** The chat is on screen. */
  active: boolean;
  /** Back to before a prompt; missing while a turn is under way. */
  rewind?: (item: PromptItem) => void;
}

export interface ChatCommands {
  picking: boolean;
  pick: (item: PromptItem) => void;
  closePicker: () => void;
  status: StatusView | null;
  readAgain: () => void;
  closeStatus: () => void;
}

// /rewind and /status typed in a Claude Code chat's composer, answered in the chat.
export function useChatCommands({ terminalId, active, rewind }: ChatCommandsTab): ChatCommands {
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState<StatusView | null>(null);
  const rewindNow = useRef(rewind);
  rewindNow.current = rewind;
  const reading = useRef(false);

  const read = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    setStatus({ state: "reading" });
    // Closed meanwhile, the dialog stays closed.
    try {
      const groups = await driving(terminalId, () => readStatus(terminalId));
      setStatus((shown) => shown && { state: "read", groups });
    } catch (error) {
      setStatus((shown) => shown && { state: "failed", error: (error as Error).message });
    } finally {
      reading.current = false;
    }
  }, [terminalId]);

  // A turn that starts with the list open closes it, rather than leave it to
  // come back by itself once the turn is over.
  useEffect(() => {
    if (!rewind) setPicking(false);
  }, [rewind]);

  useEffect(() => {
    if (!active) return;
    return registerChatCommands(terminalId, (command) => {
      if (command === "status") {
        void read();
        return "done";
      }
      if (!rewindNow.current) {
        toast.info("Claude is still working. Rewind once it's done.");
        return "kept";
      }
      setPicking(true);
      return "done";
    });
  }, [terminalId, active, read]);

  return {
    picking,
    pick: useCallback((item: PromptItem) => {
      setPicking(false);
      rewindNow.current?.(item);
    }, []),
    closePicker: useCallback(() => setPicking(false), []),
    status,
    readAgain: useCallback(() => void read(), [read]),
    closeStatus: useCallback(() => setStatus(null), []),
  };
}
