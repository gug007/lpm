import { BrowserOpenURL } from "../../bridge/runtime";
import { feedbackMeta, signedFeedback } from "../components/feedbackDraft";
import { writeClipboard } from "../copyToClipboard";
import { newIssueUrl } from "../githubIssue";
import { toast } from "../notifications/toast";
import { useSupportChat, type SupportChat } from "./supportChatStore";

// GitHub turns away a new-issue link much past this, so a longer fix goes by
// the clipboard and the issue holds a place to paste it.
const MAX_ISSUE_URL = 7500;

const meta = (chat: SupportChat) => feedbackMeta(chat.version ?? "", chat.platform || "this computer");

/** What the user adds to a report already on GitHub: their words and their version. */
export function reportDetails(chat: SupportChat): string {
  return signedFeedback(chat.report, meta(chat));
}

/** Opens the report the chat matched on GitHub with the user's details on the clipboard, to paste as a comment. */
export async function joinReport(chat: SupportChat): Promise<void> {
  const report = chat.match;
  if (!report) return;
  const pictures = chat.images.length + chat.attachments.length > 0 ? " Add your pictures and files there too." : "";
  if (await writeClipboard(reportDetails(chat))) {
    toast.success(`Your details are copied. Paste them as a comment on #${report.number}.${pictures}`);
  } else {
    toast.error("Couldn't copy your details. Copy them from the chat instead.");
  }
  BrowserOpenURL(report.url);
}

function issueBody(chat: SupportChat, patch: string): string {
  return [
    chat.report.trim(),
    "",
    "**The fix**, from lpm's support chat. It applies with `git apply`:",
    "",
    "```diff",
    patch.trimEnd(),
    "```",
    "",
    "---",
    meta(chat),
  ].join("\n");
}

/** A new issue carrying the fix as a patch, and whether the patch must be pasted into it. */
export function fixIssue(chat: SupportChat, title: string, patch: string): { url: string; paste: boolean } {
  if (patch.length <= MAX_ISSUE_URL) {
    const url = newIssueUrl({ title, body: issueBody(chat, patch), labels: ["bug"] });
    if (url.length <= MAX_ISSUE_URL) return { url, paste: false };
  }
  const placeholder = "Paste the fix here: it's on your clipboard.";
  return { url: newIssueUrl({ title, body: issueBody(chat, placeholder), labels: ["bug"] }), paste: true };
}

/** Opens a new issue with the chat's fix, the patch on the clipboard if it's too long for the link. */
export async function sendFixAsIssue(chat: SupportChat, fix: { title: string; patch: string }): Promise<void> {
  const issue = fixIssue(chat, fix.title, fix.patch);
  if (issue.paste) {
    if (!(await writeClipboard(fix.patch))) return void toast.error("Couldn't copy the fix. Try again in a moment.");
    toast.success("The fix is copied. Paste it into the issue where it says.");
  }
  BrowserOpenURL(issue.url);
  useSupportChat.getState().update(chat.id, { sentPatch: fix.patch });
}
