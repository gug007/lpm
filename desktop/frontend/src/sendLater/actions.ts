import { toast } from "../notifications/toast";
import { showTab } from "../openLinks";
import { useAppStore } from "../store/app";
import { useComposerStore } from "../store/composer";
import { deliverPromptDraft, type PromptTies } from "../store/composerDrafts";
import { saveDraft, unsaveDraft, type SavedDraftRow } from "../store/messageHistory";
import {
  holdForEdit,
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
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { todoFreeFor, todoStillWaits, todoWaitsHere } from "../todoTab";
import { keepAsDraft } from "./closeout";
import { promptPreview } from "./preview";
import { promptNoun } from "./status";

// What a mounted composer lends to the actions below: putting a prompt back in
// its input, opening its Send later picker for a prompt already scheduled, and
// opening its History on Drafts or on Scheduled. Each `open` says whether the
// input is on screen; asked for while it isn't, it opens once the input is back.
export interface ComposerSendLaterHost {
  restore: (text: string, images: Record<string, string>, ties?: PromptTies) => void;
  onScreen: () => boolean;
  openPicker: (item: ScheduledPrompt) => boolean;
  openDrafts: () => boolean;
  openScheduled: () => boolean;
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
  "projectName" | "historyKey" | "terminalLabel" | "agent" | "text" | "images" | "todoId" | "draftId"
>;

// A prompt just filed with the drafts. `id` is empty when the draft can't be
// named (the demo keeps none).
export interface SavedDraft extends HomedPrompt, SavedDraftRow {}

// How long something to show waits for an input brought into view, and for one
// whose project has to open first.
const INPUT_WAIT_MS = 2_000;
const OPENING_WAIT_MS = 17_000;

type ShowInInput = (host: ComposerSendLaterHost) => boolean;

const hosts = new Map<string, ComposerSendLaterHost>();
const wanted = new Map<string, { until: number; show: ShowInInput }>();

export function registerComposerHost(historyKey: string, host: ComposerSendLaterHost): () => void {
  hosts.set(historyKey, host);
  const want = wanted.get(historyKey);
  if (want) {
    wanted.delete(historyKey);
    if (Date.now() <= want.until) want.show(host);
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

// Whether a prompt's project can be opened here: a connected computer's is gone
// while that computer is.
function canOpen(home: PromptHome): boolean {
  return (
    home.projectName === GLOBAL_TERMINALS_KEY ||
    useAppStore.getState().projects.some((p) => p.name === home.projectName)
  );
}

// Shows something in the prompt's own input: at once when it is on screen, else
// as soon as its terminal, brought into view, shows it, opening its project
// first when it isn't open. `onMissing` runs when the terminal never comes.
function showInInput(home: PromptHome, show: ShowInInput, onMissing?: () => void): void {
  const host = hosts.get(home.historyKey);
  if (host && show(host)) return;
  if (!host) {
    const wait = liveTarget(home) ? INPUT_WAIT_MS : OPENING_WAIT_MS;
    wanted.set(home.historyKey, { until: Date.now() + wait, show });
    useComposerStore.getState().setOpen(true);
  }
  showTab(home.projectName, (tab) => tab.historyKey === home.historyKey, onMissing);
}

function openDrafts(home: PromptHome): void {
  if (hosts.has(home.historyKey) || liveTarget(home)) showInInput(home, (host) => host.openDrafts());
}

function hostOnScreen(): ComposerSendLaterHost | undefined {
  return [...hosts.values()].find((host) => host.onScreen());
}

// History › Scheduled: over an input on screen, else over one that `items`
// belong to, brought into view.
export function showScheduled(items: ScheduledPrompt[]): void {
  if (hostOnScreen()?.openScheduled()) return;
  const home = items.find((i) => liveTarget(i)) ?? items.find(canOpen);
  const failed = () =>
    toast.warning("Couldn't open History", {
      description: "The prompts are in History › Scheduled, in any terminal's prompt box.",
    });
  if (home) showInInput(home, (host) => host.openScheduled(), failed);
  else failed();
}

// Off the schedule and back into its input, still the to-do it is, and with how
// it was to go out.
function putBackToEdit(removed: ScheduledPrompt): void {
  const { draftId } = removed;
  putBack(removed, { todoId: todoStillWaits(removed.todoId) ? removed.todoId : undefined, edited: timingOf(removed), draftId });
}

// Undo takes the draft back out of History into its input; one it was opened
// from is in History again as it was. With that input not open here, the prompt
// stays a draft rather than going nowhere.
function undoSavedDraft(draft: SavedDraft): void {
  if (!canPutBack(draft)) {
    toast("Kept as a draft", {
      description: "Its terminal isn't open here, so the prompt is in History › Drafts.",
    });
    return;
  }
  unsaveDraft(draft).catch((err) => toast.error(`Couldn't undo it: ${String(err)}`));
  putBack(draft, { draftId: draft.before?.id });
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
  const { projectName, historyKey, terminalLabel, text, images, draftId } = prompt;
  const saved = await saveDraft({ text, projectName, terminalId: historyKey, terminalLabel, images, draftId });
  return () => announceSavedDraft({ ...saved, projectName, historyKey, text, images });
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

// Says what holds a prompt that Send now can't get past. `showsTab` puts its tab
// on screen at once; said later, when you may be typing elsewhere, it is offered.
function sayWait(item: ScheduledPrompt, showsTab: boolean): boolean {
  const hold = useSendLater.getState().holds[item.id];
  const wait = hold && NEEDS_YOU[hold];
  if (!wait) return false;
  const target = liveTarget(item);
  const openTab = () => target && useAppStore.getState().focusProjectTerminal(item.projectName, target.id);
  toast(wait.title(item.terminalLabel || "The agent"), {
    description: wait.description,
    action: target && !showsTab ? { label: "Open tab", onClick: openTab } : undefined,
  });
  if (showsTab) openTab();
  return true;
}

// How long a missed prompt sent now is followed for something that holds it.
const HOLD_WATCH_MS = 10_000;

// A missed prompt was never tried, so what holds it shows only once it is. An
// agent still starting is given that long: lpm may have opened just now.
function sayWaitOnceTried(item: ScheduledPrompt, watchMs: number): void {
  const holdOf = () => useSendLater.getState().holds[item.id];
  const waiting = () => useSendLater.getState().items.some((i) => i.id === item.id);
  const stop = useSendLater.subscribe(() => {
    const done = !waiting() || (holdOf() !== "starting" && sayWait(item, false));
    if (!done) return;
    stop();
    clearTimeout(timer);
  });
  const timer = setTimeout(() => {
    stop();
    if (holdOf() === "starting") sayWait(item, false);
  }, watchMs);
}

export const openingToastId = (item: ScheduledPrompt) => `send-later-opening-${item.id}`;

// A missed prompt whose terminal isn't open yet: the runner opens a project in
// the background, but not the global Terminals, and has to wait for a computer
// that isn't connected.
function openToSend(item: ScheduledPrompt): void {
  const label = item.terminalLabel || "its terminal";
  if (item.projectName === GLOBAL_TERMINALS_KEY) useAppStore.getState().setView("terminals");
  toast(canOpen(item) ? `Opening ${label}` : `${label} isn't connected right now`, {
    id: openingToastId(item),
    description: canOpen(item) ? "The prompt goes in once it's ready." : "The prompt goes in once it's back.",
  });
}

// Send now skips the wait for the agent to finish. A wait it can't skip is said,
// and shown in its tab.
export function sendScheduledNow(item: ScheduledPrompt): void {
  const missed = item.state === "missed";
  const opens = missed && !liveTarget(item);
  sendPromptNow(item.id).then(
    () => opens && openToSend(item),
    (err) => toast.error(`Couldn't send it: ${String(err)}`),
  );
  if (!sayWait(item, true) && missed) sayWaitOnceTried(item, opens ? OPENING_WAIT_MS : HOLD_WATCH_MS);
}

// Put a prompt in its input to change it. One set for a time stays on the
// schedule, held until the change is saved or canceled; one queued behind its
// agent, or whose time was missed, comes off to be sent or timed again.
export async function editScheduled(item: ScheduledPrompt): Promise<void> {
  if (!canPutBack(item)) return toDrafts(item);
  if (!isWhenDone(item) && item.state !== "missed") {
    const held = await holdForEdit(item.id, true).then(() => true, () => false);
    if (held) putBack(item, { editing: item.id });
    return;
  }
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
        const { projectName, historyKey, terminalLabel, agent, text, images, kind, repeatMs, after, createdAt, draftId } = removed;
        const dueAt = isWhenDone(removed) ? Date.now() : Math.max(removed.dueAt, Date.now() + 60_000);
        const tab = liveTarget(removed)?.id;
        const todoId = tab && todoFreeFor(removed.todoId, tab) ? removed.todoId : undefined;
        void scheduleWithUndo(
          { projectName, historyKey, terminalLabel, agent, text, images, dueAt, kind, repeatMs, after, createdAt, todoId, draftId },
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
    const saved = await keepAsDraft(item);
    announceSavedDraft({
      ...saved,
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
// chosen from (the History popover's composer), else in the prompt's own, brought
// into view. One whose project can't be opened now is moved from any input.
export function newTimeFor(item: ScheduledPrompt, fromHistoryKey?: string): void {
  const from = (fromHistoryKey && hosts.get(fromHistoryKey)) || (canOpen(item) ? undefined : hostOnScreen());
  if (from) {
    from.openPicker(item);
    return;
  }
  const failed = () => {
    // Its terminal is closed: filed with the drafts by then, and said so.
    if (!useSendLater.getState().items.some((i) => i.id === item.id)) return;
    toast.warning(`Couldn't open ${item.terminalLabel || "its terminal"}`, {
      description: "The prompt is still on hold in History › Scheduled.",
      action: { label: "Keep as draft", onClick: () => void keepScheduledAsDraft(item) },
    });
  };
  if (canOpen(item)) showInInput(item, (host) => host.openPicker(item), failed);
  else failed();
}
