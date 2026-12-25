import type { JobInfo } from "./jobsFormat";
import { joinWords } from "./jobsScheduleRules";
import { splitSendTo } from "./sendTo";

// What disconnecting a Telegram bot takes with it, for the question asked first.
export interface TelegramLoss {
  // "@acme_ops_bot".
  bot: string;
  chats: number;
  // Config sync carries it to other computers.
  synced: boolean;
  // The automations it is known to cut off; null while that isn't known.
  jobs: JobInfo[] | null;
}

const NAMED = 3;

function jobNames(jobs: JobInfo[]): string {
  const names = jobs.slice(0, NAMED).map((job) => `“${job.label || job.id}”`);
  const more = jobs.length - names.length;
  return joinWords(more > 0 ? [...names, `${more} more`] : names);
}

// The automations among `rows` that send results to Telegram. Null when a
// computer listed one without saying where it sends, as older builds do.
export function telegramSenders(rows: JobInfo[]): JobInfo[] | null {
  const valid = rows.filter((row) => row.valid);
  if (valid.some((row) => !row.sendTo)) return null;
  return valid.filter((row) => row.sendTo!.some((id) => splitSendTo(id).service === "telegram"));
}

function jobsSentence(jobs: JobInfo[] | null): string {
  if (!jobs) return " Automations that send results there will have nowhere to post.";
  const elsewhere = jobs.filter((job) => job.sendTo?.some((id) => splitSendTo(id).service !== "telegram"));
  const nowhere = jobs.filter((job) => !elsewhere.includes(job));
  return (
    (nowhere.length > 0 ? ` ${jobNames(nowhere)} will have nowhere to post.` : "") +
    (elsewhere.length > 0 ? ` ${jobNames(elsewhere)} will post in lpm only.` : "")
  );
}

export function telegramLossText({ bot, chats, synced, jobs }: TelegramLoss): string {
  const what = chats === 0 ? bot : `${bot} and its ${chats === 1 ? "chat" : `${chats} chats`}`;
  const back = chats === 0 ? "" : ", and Start tapped again";
  return `lpm forgets ${what}${synced ? ", on your synced computers too" : ""}.${jobsSentence(jobs)} To come back you need the bot's token${back}.`;
}
