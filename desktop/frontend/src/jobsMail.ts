import type { MailAccount } from "./components/settings/mailCommands";
import type { JobDraft } from "./jobsFormat";

// The connected account an automation's saved name stands for: its name or its
// address, whatever the case, as the backend matches them (event_happening.rs).
export function mailAccountNamed(accounts: MailAccount[], name: string): MailAccount | undefined {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  return accounts.find((a) => a.name.toLowerCase() === wanted || a.address.toLowerCase() === wanted);
}

// What has to be connected before an email can start this automation: "Gmail"
// with no account at all, or the account it names. Null when nothing does, and
// while that isn't known.
export function mailMissing(draft: JobDraft, accounts: MailAccount[] | null | undefined): string | null {
  if (draft.scheduleKind !== "event" || draft.eventOn !== "mailReceived" || !accounts) return null;
  if (accounts.length === 0) return "Gmail";
  const name = draft.eventAccount.trim();
  return name && !mailAccountNamed(accounts, name) ? name : null;
}
