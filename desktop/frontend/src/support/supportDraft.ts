import { create } from "zustand";
import { EMPTY_COMPOSER, type ComposerValue } from "../composerValue";
import type { SupportAttachment } from "./supportChatStore";
import { takeKeptReport } from "./supportReportKept";

interface SupportDraft {
  value: ComposerValue;
  attachments: SupportAttachment[];
}

const EMPTY: SupportDraft = { value: EMPTY_COMPOSER, attachments: [] };

// The report being written, until it's sent, so closing the support window to
// look at the bug again doesn't lose it. In memory alone: unsent words are
// nobody's but the user's, and end with lpm.
export const useSupportDraft = create<SupportDraft>(() => EMPTY);

/** What the message box opens with: the unsent words, or a report kept through
 *  an update, which is taken once so it can't come back over newer words. */
export function openSupportDraft(): ComposerValue {
  const { value } = useSupportDraft.getState();
  if (value.text) return value;
  const kept = takeKeptReport();
  if (kept) editSupportDraft({ ...EMPTY_COMPOSER, text: kept });
  return useSupportDraft.getState().value;
}

export function editSupportDraft(value: ComposerValue): void {
  useSupportDraft.setState({ value });
}

export function clearSupportDraft(): void {
  useSupportDraft.setState(EMPTY);
}
