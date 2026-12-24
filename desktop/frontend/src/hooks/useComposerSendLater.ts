import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "../notifications/toast";
import { queueWhenDone, registerComposerHost, scheduleWithUndo, type InputPrompt } from "../sendLater/actions";
import { choiceAt, DEFAULT_CHOICE, loadLastChoice, saveLastChoice, type LastChoice } from "../sendLater/lastChoice";
import { whenDoneCopy } from "../sendLater/status";
import { shortWhenLabel } from "../sendLater/time";
import { withRepeat } from "../sendLater/repeat";
import type { PromptTies } from "../store/composerDrafts";
import { requeueOf, reschedulePrompt, type EditedTiming, type ScheduledPrompt, type ScheduledPromptKind } from "../store/sendLater";

export interface ComposerPrompt extends PromptTies {
  id: string;
  text: string;
  images: Record<string, string>;
}

interface Options {
  projectName: string;
  historyKey: string;
  targetLabel: string;
  // The agent running in the terminal, empty for a plain shell.
  agent: string;
  // How the prompt in the input was to go out before it was taken back to edit.
  edited: EditedTiming | undefined;
  // The prompt in the input, or null when there's nothing to send.
  readPrompt: () => ComposerPrompt | null;
  // Guard against a second send, save or schedule of the same prompt at once.
  claim: (id: string) => boolean;
  release: (id: string) => void;
  // Clear the prompt from the input the way a send does.
  retire: (id: string) => void;
  // Put a prompt back into the input.
  restore: (text: string, images: Record<string, string>, ties?: PromptTies) => void;
  // Whether the input is on screen.
  shown: boolean;
}

// The picker is open for the prompt in the input, or to move a waiting one.
export type SendLaterPicker =
  | { mode: "new"; initialAt: number; initialRepeatMs: number; lastUsedAt: number | null }
  | { mode: "reschedule"; item: ScheduledPrompt; initialAt: number; lastUsedAt: number | null };

// The picker opens on the time last picked, or the default one; only a real
// past pick is marked "last used".
function rememberedTimes(now: number): { lastUsedAt: number | null; suggestedAt: number } {
  const last = loadLastChoice();
  return { lastUsedAt: last && choiceAt(last, now), suggestedAt: choiceAt(last ?? DEFAULT_CHOICE, now) };
}

export function useComposerSendLater({
  projectName,
  historyKey,
  targetLabel,
  agent,
  edited,
  readPrompt,
  claim,
  release,
  retire,
  restore,
  shown,
}: Options) {
  const [picker, setPicker] = useState<SendLaterPicker | null>(null);
  // History › Drafts, asked for by a Saved to Drafts toast. Asked for while
  // the input is off screen, it opens once the input is back.
  const [draftsOpen, setDraftsOpen] = useState(false);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  const openForPrompt = useCallback(() => {
    const prompt = readPrompt();
    if (!prompt) return;
    const now = Date.now();
    const { lastUsedAt, suggestedAt } = rememberedTimes(now);
    const before = prompt.edited;
    const initialAt = before && before.dueAt > now ? before.dueAt : suggestedAt;
    setPicker({ mode: "new", initialAt, initialRepeatMs: before?.repeatMs ?? 0, lastUsedAt });
  }, [readPrompt]);

  const openForItem = useCallback((item: ScheduledPrompt) => {
    const now = Date.now();
    const { lastUsedAt, suggestedAt } = rememberedTimes(now);
    setPicker({ mode: "reschedule", item, initialAt: item.dueAt > now ? item.dueAt : suggestedAt, lastUsedAt });
  }, []);

  useEffect(
    () =>
      registerComposerHost(historyKey, {
        restore: (text, images, ties) => restoreRef.current(text, images, ties),
        openPicker: openForItem,
        openDrafts: () => {
          setDraftsOpen(true);
          return shownRef.current;
        },
      }),
    [historyKey, openForItem],
  );

  const close = useCallback(() => setPicker(null), []);
  const closeDrafts = useCallback(() => setDraftsOpen(false), []);

  // Hand the prompt in the input to `put`, which clears it from the input once
  // it's on the schedule. True once it's there.
  const takeInput = useCallback(
    async (
      put: (prompt: InputPrompt, placed: () => void, edited: EditedTiming | undefined) => Promise<boolean>,
    ): Promise<boolean> => {
      const prompt = readPrompt();
      if (!prompt || !claim(prompt.id)) return false;
      try {
        const { text, images, todoId } = prompt;
        const input = { projectName, historyKey, terminalLabel: targetLabel, agent, text, images, todoId };
        return await put(input, () => retire(prompt.id), prompt.edited);
      } finally {
        release(prompt.id);
      }
    },
    [readPrompt, claim, release, retire, projectName, historyKey, targetLabel, agent],
  );

  const pick = useCallback(
    async (at: number, kind: ScheduledPromptKind, choice: LastChoice | null, repeatMs = 0) => {
      const current = picker;
      if (!current) return;
      if (choice) saveLastChoice(choice);
      if (current.mode === "reschedule") {
        setPicker(null);
        try {
          await reschedulePrompt(current.item.id, at, kind, repeatMs);
          toast.success(`Rescheduled for ${shortWhenLabel(at, Date.now())}`);
        } catch (err) {
          toast.error(`Couldn't reschedule it: ${String(err)}`);
        }
        return;
      }
      const done = withRepeat(`Scheduled for ${shortWhenLabel(at, Date.now())}`, repeatMs);
      const scheduled = await takeInput((prompt, placed) =>
        scheduleWithUndo({ ...prompt, dueAt: at, kind, repeatMs }, done, "Couldn't schedule it", placed),
      );
      if (scheduled) setPicker(null);
    },
    [picker, takeInput],
  );

  const copy = whenDoneCopy(agent, targetLabel, requeueOf(edited).after);
  const sendWhenDone = useCallback(
    () =>
      takeInput((prompt, placed, before) => queueWhenDone({ ...prompt, ...requeueOf(before) }, copy.queued, placed)),
    [takeInput, copy.queued],
  );

  return {
    picker,
    openForPrompt,
    openForItem,
    close,
    pick,
    sendWhenDone,
    whenDoneHint: copy.hint,
    draftsOpen: draftsOpen && shown,
    closeDrafts,
  };
}
