import { GITHUB_REPO, GITHUB_REPO_URL } from "../githubIssue";
import type { SupportAttachment } from "./supportChatStore";

const ATTACHMENT_WORDS: Record<SupportAttachment["kind"], string> = {
  screenshot: "A screenshot of lpm",
  picture: "A picture",
  log: "Lines from lpm's log, which I reviewed",
  config: "A project's lpm config, with names and paths taken out",
  file: "A file",
  recording: "A screen recording of lpm: what I clicked when, a picture of the window after each click, and the video",
};

const OPENING = `I'm using lpm (${GITHUB_REPO_URL}), version `;

/** Where the user's words start in a prompt `supportPrompt` wrote, or in the
 *  start of one; null for any other. */
export function reportStart(text: string): number | null {
  if (!text.trimStart().startsWith(OPENING)) return null;
  const at = text.indexOf("\n\n");
  return at === -1 ? null : at + 2;
}

export interface SupportBrief {
  /** What the user wrote. */
  report: string;
  /** The app's version, "dev" for a build that isn't a release. */
  version: string;
  platform: string;
  /** What the chat's copy of lpm's source was checked out at. */
  sourceRef: string;
  /** The branch the fix goes on. */
  branch: string;
  /** Pictures the user attached, which the report's [Image #N] marks stand for. */
  images?: { token: number; path: string }[];
  attachments?: SupportAttachment[];
}

// The first message the support chat's agent gets: the user's own words, then
// what this folder is and how far it may go. Everything past finding the cause
// waits for the user, and nothing of theirs leaves the computer in a pull request.
export function supportPrompt({
  report,
  version,
  platform,
  sourceRef,
  branch,
  images = [],
  attachments = [],
}: SupportBrief): string {
  const attached = [
    ...images.map(({ token, path }) => `[Image #${token}]: ${path}`),
    ...attachments.map(({ kind, path }) => `${ATTACHMENT_WORDS[kind]}: ${path}`),
  ];
  return [
    `${OPENING}${version || "dev"} on ${platform || "this computer"}, and need help with it:`,
    "",
    report.trim(),
    ...(attached.length ? ["", "What I attached, yours to read:", ...attached] : []),
    "",
    `You're lpm support. This folder is a fresh copy of lpm's own source at ${sourceRef}, on branch ${branch}, made just for this chat. Please:`,
    "1. Work out what's going on from this source. For a question, answer it; for an idea, say how it could fit lpm.",
    "2. For a bug, find the cause. Ask me before reading anything outside this folder, such as lpm's logs or my projects, and never change anything outside it.",
    "3. Reproduce the bug with a test that fails, fix it so the test passes, and run the tests and checks for what you changed. Follow AGENTS.md and keep the change small.",
    `4. Show me what changed and ask before opening a pull request. Only once I say yes: fork ${GITHUB_REPO} with \`gh repo fork --remote\`, push this branch to my fork and open a pull request against ${GITHUB_REPO}'s main with \`gh pr create\`, saying what the problem was, its cause, the fix and the test. Never put my logs, file paths, project names or this chat in it.`,
    "If `gh` isn't installed or signed in, tell me and give me the steps. If I'd rather just tell the team, help me write a GitHub issue instead.",
  ].join("\n");
}
