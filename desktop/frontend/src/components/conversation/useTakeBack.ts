import { useCallback, useRef, useState } from "react";
import { driving } from "../../conversation/driving";
import { promptToEdit, type PendingPrompt } from "../../conversation/pending";
import { takeBackQueued, type QueuedTaken } from "../../conversation/takeBackQueued";
import { toast } from "../../notifications/toast";

const WHY: Record<Exclude<QueuedTaken, "taken">, () => void> = {
  read: () => toast.info("Claude has already read that message", { description: "Send another one to add to it." }),
  mixed: () =>
    toast.error("Couldn't take the message back", {
      description: "It waits together with messages sent from somewhere else. Press ↑ in the terminal to change them.",
    }),
  covered: () =>
    toast.error("Couldn't take the message back", {
      description: "Something else is open in Claude's terminal. Your message is still waiting.",
    }),
};

export interface TakeBack {
  /** The message on its way back. */
  taking: string | null;
  takeBack: (id: string) => void;
}

/** Takes a message Claude hasn't read yet out of its queue, for `edit` to put in the message box. */
export function useTakeBack(
  terminalId: string,
  pending: PendingPrompt[],
  dismiss: (id: string) => void,
  edit: (text: string, images?: Record<string, string>) => void,
): TakeBack {
  const [taking, setTaking] = useState<string | null>(null);
  const busy = useRef(false);
  const latest = useRef({ pending, edit });
  latest.current = { pending, edit };
  const takeBack = useCallback(
    async (id: string) => {
      if (busy.current) return;
      const queued = latest.current.pending.filter((prompt) => prompt.queued && !prompt.failed && !prompt.panel);
      const at = queued.findIndex((prompt) => prompt.id === id);
      if (at === -1) return;
      busy.current = true;
      setTaking(id);
      try {
        const taken = await driving(terminalId, () => takeBackQueued(terminalId, queued, at));
        if (taken !== "taken") return WHY[taken]();
        const { text, images } = promptToEdit(queued[at]);
        dismiss(id);
        latest.current.edit(text, images);
      } finally {
        busy.current = false;
        setTaking(null);
      }
    },
    [terminalId, dismiss],
  );
  return { taking, takeBack: (id) => void takeBack(id) };
}
