import { dayOf } from "./jobNextRun";
import type { MailPreview } from "./components/settings/mailCommands";

// "3 emails in the last 30 days match", or null when none does.
export function matchesText(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? "1 email in the last 30 days matches"
    : `${count.toLocaleString()} emails in the last 30 days match`;
}

export const NO_MATCH = "No email from the last 30 days matches";

// "Yesterday", "Friday", "Dec 22".
export function mailDay(at: number, now: Date = new Date()): string {
  const day = dayOf(new Date(at), now);
  return day.charAt(0).toUpperCase() + day.slice(1);
}

export function uncheckedText({ unchecked }: MailPreview): string | null {
  if (unchecked.length === 0) return null;
  return `Couldn't check ${unchecked.join(", ")}`;
}
