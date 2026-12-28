import { toast } from "../notifications/toast";
import { sendScheduledNow } from "../sendLater/actions";
import { keepChangesFresh } from "../sendLater/freshChanges";
import { withRepeat } from "../sendLater/repeat";
import { shortWhenLabel } from "../sendLater/time";
import { holdForEdit, savePrompt, useSendLater, type ScheduledPrompt } from "../store/sendLater";
import type { ComposerPrompt } from "./useComposerSendLater";

interface ScheduledEditProps {
  terminalId: string;
  // The scheduled prompt the one in the input changes, if any.
  editing: string | null;
  // The prompt in the input, or null when there's nothing to save.
  read: () => ComposerPrompt | null;
  // Its text as the agent is to get it, or null when it can't be saved yet.
  ready: (prompt: ComposerPrompt) => Promise<string | null>;
  // Guard against a second save or send of the same prompt at once.
  claim: (id: string) => boolean;
  release: (id: string) => void;
  // Clears the input, which no longer changes the prompt on the schedule.
  leave: () => void;
}

export interface ScheduledEdit {
  item: ScheduledPrompt;
  save: () => void;
  sendNow: () => void;
  cancel: () => void;
}

// What was saved goes out at once when its time came during the edit, which held it.
function savedText(item: ScheduledPrompt): string {
  if (item.state === "due") return "Saved. Its time has come, so it goes out now";
  if (item.state === "missed") return "Saved. Its time has passed, so give it a new one";
  return withRepeat(`Saved for ${shortWhenLabel(item.dueAt, Date.now())}`, item.repeatMs);
}

// A prompt on the schedule whose words are in the input to be changed. It keeps
// its time and its repeat: the input saves to it instead of sending. Null when
// the input holds an ordinary prompt, or one that has left the schedule since.
export function useScheduledEdit({ terminalId, editing, read, ready, claim, release, leave }: ScheduledEditProps): ScheduledEdit | null {
  const item = useSendLater((s) => (editing ? s.items.find((i) => i.id === editing) : undefined));
  if (!item) return null;

  const save = async (): Promise<ScheduledPrompt | null> => {
    const prompt = read();
    if (!prompt || !claim(prompt.id)) return null;
    try {
      const text = await ready(prompt);
      if (text === null) return null;
      const saved = await savePrompt(item.id, keepChangesFresh(text, terminalId), prompt.images);
      leave();
      return saved;
    } catch (err) {
      toast.error(`Couldn't save it: ${String(err)}`);
      return null;
    } finally {
      release(prompt.id);
    }
  };

  return {
    item,
    save: () => void save().then((saved) => saved && toast.success(savedText(saved))),
    sendNow: () => void save().then((saved) => saved && sendScheduledNow(saved)),
    cancel: () => {
      void holdForEdit(item.id, false).catch(() => {});
      leave();
    },
  };
}
