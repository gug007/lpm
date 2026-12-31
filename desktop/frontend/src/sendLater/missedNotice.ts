import { tabHomeName } from "../components/ProjectNameDisplay";
import { readLocalJson, writeLocalJson } from "../localJson";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { notifyUnattended } from "../projectNotifyGate";
import { useAppStore } from "../store/app";
import { isWhenDone, useSendLater, waitsOn, type AfterTab, type ScheduledPrompt } from "../store/sendLater";
import { newTimeFor, sendScheduledNow, showScheduled } from "./actions";
import { promptPreview } from "./preview";
import { promptNoun } from "./status";
import { addDays, startOfDay, whenLabel } from "./time";

const NOTICE_ID = "send-later-missed";

// Missed prompts whose notice was acted on or closed, so one left on hold isn't
// announced again on every launch. By its time too: one given a new time can
// miss that as well.
const SEEN_KEY = "lpm:send-later:announced-missed:v2";
const seenKey = (item: ScheduledPrompt) => `${item.id}@${item.dueAt}`;

const loadSeen = () =>
  new Set(readLocalJson<string[]>(SEEN_KEY, (keys) => (Array.isArray(keys) ? keys : undefined), []));

const missedNow = () => useSendLater.getState().items.filter((i) => i.state === "missed");
const homeOf = (projectName: string) => tabHomeName(projectName, useAppStore.getState().projects);

interface Words {
  title: string;
  description: string;
}

function waitedOnTabs(tabs: AfterTab[]): string {
  if (tabs.length > 1) return `${tabs.length} tabs`;
  return `${tabs[0].label || "another tab"} · ${homeOf(tabs[0].projectName)}`;
}

function wordsFor(items: ScheduledPrompt[], away: string): Words {
  if (items.length > 1) {
    return {
      title: `${items.length} scheduled prompts weren't sent`,
      description: `They came due while ${away}. Each is on hold in its terminal's prompt box and in History › Scheduled.`,
    };
  }
  const [item] = items;
  const where = `${item.terminalLabel || "its terminal"} · ${homeOf(item.projectName)}`;
  const waitedOn = item.after ? waitedOnTabs(waitsOn(item)) : where;
  const why = isWhenDone(item)
    ? `was waiting for ${waitedOn} to finish when lpm closed`
    : `was due ${whenLabel(item.dueAt, Date.now())} in ${where}, while ${away}`;
  return {
    title: `A ${promptNoun(item).toLowerCase()} prompt wasn't sent`,
    description: `“${promptPreview(item.text, 60)}” ${why}. It's on hold in that terminal's prompt box and in History › Scheduled.`,
  };
}

// The notice on screen: the prompts it is about, and what follows them.
interface Notice {
  items: ScheduledPrompt[];
  // Some were found missed at launch.
  atLaunch: boolean;
  stop: () => void;
}

let notice: Notice | null = null;

function show(): Words | null {
  if (!notice) return null;
  const { items, atLaunch } = notice;
  const asleep = `the ${MACHINE.noun} was asleep`;
  const words = wordsFor(items, atLaunch ? `lpm wasn't running or ${asleep}` : asleep);
  const [item] = items;
  toast.warning(words.title, {
    id: NOTICE_ID,
    description: words.description,
    event: "sendLater",
    onClose: closed,
    ...(items.length > 1
      ? { action: { label: "Show them", onClick: () => showScheduled(items) } }
      : {
          action: { label: "Send now", onClick: () => sendScheduledNow(item) },
          actions: [{ label: "Pick a new time", onClick: () => newTimeFor(item) }],
        }),
  });
  return words;
}

function closed(): void {
  if (!notice) return;
  notice.stop();
  const done = new Set([...notice.items.map(seenKey), ...loadSeen()]);
  notice = null;
  writeLocalJson(SEEN_KEY, missedNow().map(seenKey).filter((key) => done.has(key)));
}

// One sent, moved or removed elsewhere leaves the notice, which closes with the
// last of them.
function follow(): void {
  if (!notice) return;
  const still = new Set(missedNow().map(seenKey));
  const items = notice.items.filter((item) => still.has(seenKey(item)));
  if (items.length === notice.items.length) return;
  if (items.length === 0) {
    toast.dismiss(NOTICE_ID);
    return;
  }
  notice.items = items;
  show();
}

// "Today" on a notice left up overnight is wrong by morning.
function eachNewDay(run: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    timer = setTimeout(() => {
      run();
      arm();
    }, startOfDay(addDays(Date.now(), 1)) - Date.now() + 1_000);
  };
  arm();
  return () => clearTimeout(timer);
}

// Tells of prompts that missed their time, in one notice that stays until it is
// acted on or closed. `atLaunch`: they were found missed when lpm started, so it
// may have been closed then rather than the machine asleep.
export function announceMissed(items: ScheduledPrompt[], atLaunch: boolean): void {
  const seen = loadSeen();
  const shown = new Set(notice?.items.map(seenKey));
  const missed = items.filter((i) => i.state === "missed" && !seen.has(seenKey(i)));
  if (missed.every((i) => shown.has(seenKey(i)))) return;
  notice?.stop();
  const stops = [useSendLater.subscribe(follow), eachNewDay(show)];
  notice = {
    items: missed,
    atLaunch: atLaunch || !!notice?.atLaunch,
    stop: () => stops.forEach((stop) => stop()),
  };
  const words = show();
  if (words) notifyUnattended(words.title, words.description, "sendLater");
}
