import { plural } from "../../projectArchive";
import type { MailAccount } from "./mailCommands";

// An automation that starts from a mail account's email (jobs/mail_users.rs).
export interface MailUse {
  id: string;
  label: string;
  // Empty for one that runs in no project, or in several.
  project: string;
  paused: boolean;
  // It listens to every account, rather than naming this one.
  anyAccount: boolean;
}

export interface MailUses {
  // By the account's id.
  accounts: Record<string, MailUse[]>;
  // Automations that couldn't be read, so nobody knows what they start from.
  unreadable: number;
}

// An answer in another shape says nothing about who uses an account.
export function readMailUses(value: unknown): MailUses {
  const { accounts, unreadable } = (value ?? {}) as Partial<MailUses>;
  if (!accounts || typeof unreadable !== "number") throw new Error("No answer about the automations that use it.");
  return { accounts, unreadable };
}

// What removing the account does to each: those it starts will stop, but one
// that listens to every account goes on with the others.
export function whenRemoved(uses: MailUse[], others: boolean): { stop: MailUse[]; carryOn: MailUse[] } {
  const goesOn = (use: MailUse) => others && use.anyAccount;
  return { stop: uses.filter((u) => !goesOn(u)), carryOn: uses.filter(goesOn) };
}

export function stopWords(stop: MailUse[]): string {
  const one = stop.length === 1;
  const starts = `${one ? "starts" : "start"} from its mail`;
  return stop.every((u) => u.paused)
    ? `${stop.length} paused ${one ? "automation" : "automations"} ${starts} and can't without it:`
    : `${plural(stop.length, "automation")} ${starts} and will stop:`;
}

export function carryOnWords(carryOn: MailUse[]): string {
  const [first, ...rest] = carryOn;
  return rest.length === 0
    ? `${first.label} listens to every account and carries on with the others.`
    : `${carryOn.length} automations listen to every account and carry on with the others.`;
}

// What an account nothing listens to now is waiting for. `uses` is null while
// that isn't known.
export function offWords(uses: MailUse[] | null): string {
  if (!uses) return "Not listening now";
  if (uses.length === 0) return "Connected. It starts listening once an automation uses it.";
  if (uses.some((u) => !u.paused)) return "Starting to listen…";
  return uses.length === 1
    ? `Not listening: ${uses[0].label} is paused`
    : "Not listening: the automations that use it are paused";
}

export const isUnused = (account: MailAccount, uses: MailUse[] | null) =>
  account.state === "off" && uses?.length === 0;
