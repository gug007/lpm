import { SupportFix } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import { feedbackTitle } from "../components/feedbackDraft";
import { newIssueUrl } from "../githubIssue";
import { toast } from "../notifications/toast";
import { messageOf } from "../undoTurn/undoTurn";
import type { SupportChat, SupportReport } from "./supportChatStore";

// GitHub turns away a new-issue link much past this, so a longer fix goes by
// the clipboard and the issue holds a place to paste it.
const MAX_ISSUE_URL = 7500;

function meta(chat: SupportChat): string {
  return `lpm ${chat.version || "dev"} · ${chat.platform || "this computer"}`;
}

/** What the user adds to a report already on GitHub: their words and their version. */
export function reportDetails(chat: SupportChat): string {
  return `${chat.report.trim()}\n\n---\n${meta(chat)}`;
}

/** Opens the report on GitHub with the user's details on the clipboard, to paste as a comment. */
export function joinReport(chat: SupportChat, report: SupportReport): void {
  const pictures = chat.images.length + chat.attachments.length > 0 ? " Add your pictures and files there too." : "";
  void navigator.clipboard.writeText(reportDetails(chat)).then(
    () => toast.success(`Your details are copied. Paste them as a comment on #${report.number}.${pictures}`),
    () => toast.error("Couldn't copy your details. Copy them from the chat instead."),
  );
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
  const name = title || feedbackTitle(chat.report);
  const url = newIssueUrl({ title: name, body: issueBody(chat, patch), labels: ["bug"] });
  if (url.length <= MAX_ISSUE_URL) return { url, paste: false };
  const placeholder = "Paste the fix here: it's on your clipboard.";
  return { url: newIssueUrl({ title: name, body: issueBody(chat, placeholder), labels: ["bug"] }), paste: true };
}

/** Opens a new issue with the chat's fix as it is now, the patch on the clipboard if it's too long for the link. */
export async function sendFixAsIssue(chat: SupportChat & { cwd: string }): Promise<void> {
  try {
    const { title, patch }: { title: string; patch: string } = await SupportFix(chat.cwd);
    if (!patch) return void toast("Nothing in lpm's source has changed in this chat yet.");
    const issue = fixIssue(chat, title, patch);
    if (issue.paste) {
      await navigator.clipboard.writeText(patch);
      toast.success("The fix is copied. Paste it into the issue where it says.");
    }
    BrowserOpenURL(issue.url);
  } catch (err) {
    toast.error(messageOf(err));
  }
}
