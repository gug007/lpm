import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { deliverPromptDraft, type PromptTies } from "../store/composerDrafts";
import { deleteMessage, saveDraft } from "../store/messageHistory";
import {
  isWhenDone,
  removePrompt,
  schedulePrompt,
  sendPromptNow,
  timingOf,
  useSendLater,
  type NewScheduledPrompt,
  type ScheduledPrompt,
  type SendLaterHold,
} from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { todoFreeFor, todoStillWaits, todoWaitsHere } from "../todoTab";
import { keepAsDraft } from "./closeout";
import { promptPreview } from "./preview";
import { promptNoun } from "./status";

// What a mounted composer lends to the actions below: putting a prompt back in
// its input, opening its Send later picker for a prompt already scheduled, and
// opening its History on Drafts, which says whether the input is on screen.
export interface ComposerSendLaterHost {
  restore: (text: string, images: Record<string, string>, ties?: PromptTies) => void;
  openPicker: (item: ScheduledPrompt) => void;
  openDrafts: () => boolean;
}

// The terminal input a prompt belongs to.
interface PromptHome {
  projectName: string;
  historyKey: string;
}

interface HomedPrompt extends PromptHome {
  text: string;
  images: Record<string, string>;
}

// A prompt in a terminal's input, as it goes on the schedule.
export type InputPrompt = Pick<
  NewScheduledPrompt,
  "projectName" | "historyKey" | "terminalLabel" | "agent" | "text" | "images" | "todoId"
>;

// A prompt just filed with the drafts. `id` is empty when the draft can't be
// named (the demo keeps none).
export interface SavedDraft extends HomedPrompt {
  id: string;
}

// How long Drafts waits for an input brought into view to show up.
const DRAFTS_WAIT_MS = 2_000;

const hosts = new Map<string, ComposerSendLaterHost>();
const draftsWanted = new Map<string, number>();

export function registerComposerHost(historyKey: string, host: ComposerSendLaterHost): () => void {
  hosts.set(historyKey, host);
  const wantedUntil = draftsWanted.get(historyKey);
  if (wantedUntil !== undefined) {
    draftsWanted.delete(historyKey);
    if (Date.now() <= wantedUntil) host.openDrafts();
  }
  return () => {
    if (hosts.get(historyKey) === host) hosts.delete(historyKey);
  };
}

function liveTarget(home: PromptHome) {
  return (
    useTerminalTargets
      .getState()
      .byProject[home.projectName]?.find((t) => t.historyKey === home.historyKey) ?? null
  );
}

// Where a prompt taken off the schedule goes back to: the terminal's own input
// when it is on screen, else parked in that terminal's input and brought into
// view. False when its terminal isn't open in this window at all.
function canPutBack(home: PromptHome): boolean {
  return hosts.has(home.historyKey) || liveTarget(home) !== null;
}

function putBack(prompt: HomedPrompt, ties: PromptTies = {}): void {
  const host = hosts.get(prompt.historyKey);
  if (host) {
    host.restore(prompt.text, prompt.images, ties);
    return;
  }
  const target = liveTarget(prompt);
  if (!target) return;
  deliverPromptDraft(target.id, prompt.historyKey, prompt.text, prompt.images, ties);
  useAppStore.getState().focusProjectTerminal(prompt.projectName, target.id);
}

// History › Drafts in the prompt's own input: at once when it is on screen,
// else as soon as its terminal, brought into view, shows it.
function openDrafts(home: PromptHome): void {
  const host = hosts.get(home.historyKey);
  if (host?.openDrafts()) return;
  const target = liveTarget(home);
  if (!target) return;
  if (!host) draftsWanted.set(home.historyKey, Date.now() + DRAFTS_WAIT_MS);
  useAppStore.getState().focusProjectTerminal(home.projectName, target.id);
}

// Off the schedule and back into its input, still the to-do it is, and with how
// it was to go out.
function putBackToEdit(removed: ScheduledPrompt): void {
  putBack(removed, { todoId: todoStillWaits(removed.todoId) ? removed.todoId : undefined, edited: timingOf(removed) });
}

// Undo takes the draft back out of History into its input. With that input not
// open here, the prompt stays a draft rather than going nowhere.
function undoSavedDraft(draft: SavedDraft): void {
  if (!canPutBack(draft)) {
    toast("Kept as a draft", {
      description: "Its terminal isn't open here, so the prompt is in History › Drafts.",
    });
    return;
  }
  if (draft.id) deleteMessage(draft.id);
  putBack(draft);
}

export function announceSavedDraft(draft: SavedDraft): void {
  toast.success("Saved to Drafts", {
    description: `“${promptPreview(draft.text, 60)}”`,
    cancel: { label: "Open Drafts", onClick: () => openDrafts(draft) },
    action: { label: "Undo", onClick: () => undoSavedDraft(draft) },
  });
}

export const DRAFT_FAILED = "Couldn't save draft";

// File a prompt with the drafts. The call handed back says so, with Undo.
export async function fileDraft(prompt: Omit<InputPrompt, "agent" | "todoId">): Promise<() => void> {
  const { projectName, historyKey, terminalLabel, text, images } = prompt;
  const id = await saveDraft({ text, projectName, terminalId: historyKey, terminalLabel, images });
  return () => announceSavedDraft({ id, projectName, historyKey, text, images });
}

// Put a prompt on the schedule, with Undo on the toast that says so (none when
// `done` is null). `placed` runs once it's there. False, having said why, when
// it couldn't go on.
export async function scheduleWithUndo(
  prompt: NewScheduledPrompt,
  done: string | null,
  failed: string,
  placed?: () => void,
): Promise<boolean> {
  try {
    const item = await schedulePrompt(prompt);
    placed?.();
    if (done) toast.success(done, { action: { label: "Undo", onClick: () => void unschedule(item) } });
    return true;
  } catch (err) {
    toast.error(`${failed}: ${String(err)}`);
    return false;
  }
}

// Queue a prompt to go out once the agent (or a shell's command) finishes: due
// at once, held by the sender while the terminal is busy. One that was queued
// before says since when, and which other tab it waits on too.
export function queueWhenDone(
  prompt: InputPrompt & Pick<NewScheduledPrompt, "createdAt" | "after">,
  done: string | null,
  placed?: () => void,
): Promise<boolean> {
  return scheduleWithUndo({ ...prompt, dueAt: Date.now(), kind: "done", repeatMs: 0 }, done, "Couldn't queue it", placed);
}

// With nowhere to put it back, the prompt goes to the drafts instead.
async function toDrafts(item: ScheduledPrompt): Promise<void> {
  try {
    await keepAsDraft(item);
    toast("Kept as a draft", {
      description: "Its terminal isn't open here, so the prompt is in History › Drafts.",
    });
  } catch (err) {
    toast.error(`Couldn't keep it as a draft: ${String(err)}`);
  }
}

// The waits Send now can't skip, which are the user's to end: a question would
// take the prompt as its answer, a panel as keys, and a shell would run it as a
// command.
const NEEDS_YOU: Partial<Record<SendLaterHold, { title: (label: string) => string; description: string }>> = {
  asking: {
    title: (label) => `${label} is waiting for your answer`,
    description: "Answer it, and the prompt goes in right after.",
  },
  panel: {
    title: (label) => `${label} has something open in the terminal`,
    description: "Close it, and the prompt goes in right after.",
  },
  starting: {
    title: (label) => `${label} isn't running`,
    description: "Start it again in its tab, and the prompt goes in once it's ready.",
  },
};

// Send now skips the wait for the agent to finish. A wait it can't skip is said,
// and shown in its tab.
export function sendScheduledNow(item: ScheduledPrompt): void {
  sendPromptNow(item.id).catch((err) => toast.error(`Couldn't send it: ${String(err)}`));
  const hold = useSendLater.getState().holds[item.id];
  const wait = hold && NEEDS_YOU[hold];
  if (!wait) return;
  toast(wait.title(item.terminalLabel || "The agent"), { description: wait.description });
  const target = liveTarget(item);
  if (target) useAppStore.getState().focusProjectTerminal(item.projectName, target.id);
}

// Take a prompt off the schedule into the input to change it.
export async function editScheduled(item: ScheduledPrompt): Promise<void> {
  if (!canPutBack(item)) return toDrafts(item);
  const removed = await removePrompt(item.id).catch(() => null);
  if (removed) putBackToEdit(removed);
}

export async function cancelScheduled(item: ScheduledPrompt): Promise<void> {
  const removed = await removePrompt(item.id).catch(() => null);
  if (!removed) return;
  toast(`${promptNoun(removed)} prompt canceled`, {
    description: `“${promptPreview(removed.text, 60)}”`,
    action: {
      label: "Undo",
      onClick: () => {
        const { projectName, historyKey, terminalLabel, agent, text, images, kind, repeatMs, after, createdAt } = removed;
        const dueAt = isWhenDone(removed) ? Date.now() : Math.max(removed.dueAt, Date.now() + 60_000);
        const tab = liveTarget(removed)?.id;
        const todoId = tab && todoFreeFor(removed.todoId, tab) ? removed.todoId : undefined;
        void scheduleWithUndo(
          { projectName, historyKey, terminalLabel, agent, text, images, dueAt, kind, repeatMs, after, createdAt, todoId },
          null,
          "Couldn't put it back",
          () => {
            if (tab && todoId) todoWaitsHere(todoId, projectName, tab);
          },
        );
      },
    },
  });
}

export async function keepScheduledAsDraft(item: ScheduledPrompt): Promise<void> {
  try {
    const id = await keepAsDraft(item);
    announceSavedDraft({
      id,
      projectName: item.projectName,
      historyKey: item.historyKey,
      text: item.text,
      images: item.images,
    });
  } catch (err) {
    toast.error(`Couldn't keep it as a draft: ${String(err)}`);
  }
}

// Undo right after scheduling: off the schedule and back into the input.
export async function unschedule(item: ScheduledPrompt): Promise<void> {
  if (!canPutBack(item)) return toDrafts(item);
  const removed = await removePrompt(item.id).catch(() => null);
  if (removed) putBackToEdit(removed);
}

// Pick a new time for a waiting prompt, in the picker of the input it was
// chosen from (the History popover's composer), else the prompt's own.
export function newTimeFor(item: ScheduledPrompt, fromHistoryKey?: string): void {
  const host = (fromHistoryKey && hosts.get(fromHistoryKey)) || hosts.get(item.historyKey);
  if (host) host.openPicker(item);
}
