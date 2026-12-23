import { DOCS_PAGES, docsPath } from "@/lib/docs-pages";
import { FOOTER_GROUPS } from "@/lib/footer-links";
import {
  AI_AGENTS_PATH,
  AUTOMATIONS_PATH,
  CHAT_VIEW_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CONNECT_AGENTS_PATH,
  FEATURES_PATH,
  GIT_TERMINAL_MAC_PATH,
  LIMIT_CALCULATOR_PATH,
  LINUX_HOST_PATH,
  MAC_MINI_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  PROJECT_SIDEBAR_PATH,
  REVIEW_CHANGES_PATH,
  SHARE_TERMINAL_PATH,
  SKILLS_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
  WATCH_PATH,
  WEBSITE_LOGIN_PATH,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";

export type Reading = { href: string; label: string; kind: "Docs" | "Guide" };

// The docs and guides that cover what each lesson shows. Every lesson has to be
// listed, so a new one can't go up without somewhere to read on.
const READING: Record<YouTubeLessonId, string[]> = {
  "lpm-in-3-minutes": [FEATURES_PATH, docsPath("install")],
  "add-project": [docsPath("detection"), docsPath("project")],
  "start-project": [docsPath("services"), PROJECT_SIDEBAR_PATH],
  "edit-services": [docsPath("services"), docsPath("editor")],
  "switch-profiles": [docsPath("profiles")],
  "archive-projects": [PROJECT_SIDEBAR_PATH, docsPath("project")],
  "project-rows": [PROJECT_SIDEBAR_PATH],
  "project-about": [docsPath("copies-and-worktrees"), PROJECT_SIDEBAR_PATH],
  "add-action": [docsPath("actions")],
  "dynamic-action-labels": [docsPath("actions")],
  "six-action-button-ideas": [docsPath("actions")],
  "mini-apps": [docsPath("actions")],
  "action-zones": [docsPath("zones"), docsPath("actions")],
  "run-any-ai-coding-agent": [docsPath("agents"), CONNECT_AGENTS_PATH, AI_AGENTS_PATH],
  "parallel-agents": [
    docsPath("copies-and-worktrees"),
    PARALLEL_PATH,
    WORKTREE_AGENTS_PATH,
  ],
  "run-agent-commands-in-one-click": [AI_AGENTS_PATH],
  "review-code-changes": [
    docsPath("review-and-git"),
    REVIEW_CHANGES_PATH,
    GIT_TERMINAL_MAC_PATH,
  ],
  "auto-pull-complete-guide": [GIT_TERMINAL_MAC_PATH],
  "claude-code-codex-video-answers": [docsPath("agents"), AI_AGENTS_PATH],
  "claude-code-video-answer-chat": [docsPath("chat-view"), docsPath("agents"), AI_AGENTS_PATH],
  "claude-code-cost-per-answer": [docsPath("chat-view"), TOKEN_USAGE_PATH, CHAT_VIEW_PATH],
  "claude-code-website-login": [docsPath("browser-tab"), WEBSITE_LOGIN_PATH, AI_AGENTS_PATH],
  "lpm-board-every-agent": [docsPath("todos-and-board"), PARALLEL_PATH, docsPath("copies-and-worktrees")],
  "lpm-agent-kanban": [docsPath("todos-and-board"), PARALLEL_PATH, docsPath("review-and-git")],
  "claude-code-codex-nano-banana-images": [docsPath("agents"), AI_AGENTS_PATH],
  "talk-start-agent": [docsPath("talk"), docsPath("copies-and-worktrees"), MOBILE_PATH],
  todos: [docsPath("todos-and-board"), docsPath("copies-and-worktrees"), PARALLEL_PATH],
  "chat-mode": [docsPath("chat-view"), CHAT_VIEW_PATH, AI_AGENTS_PATH, MOBILE_PATH],
  "lpm-read-aloud": [docsPath("chat-view"), CHAT_VIEW_PATH, AI_AGENTS_PATH],
  "project-notifications": [AI_AGENTS_PATH, docsPath("agents")],
  "claude-code-codex-apple-watch": [WATCH_PATH, MOBILE_PATH],
  "manage-claude-code-codex-skills": [SKILLS_PATH],
  "organize-claude-code-codex-skills-folders": [SKILLS_PATH],
  "multiple-accounts": [
    docsPath("accounts-and-usage"),
    CLAUDE_ACCOUNTS_PATH,
    TOKEN_USAGE_PATH,
  ],
  "accounts-switching": [
    docsPath("accounts-and-usage"),
    CLAUDE_ACCOUNTS_PATH,
    LIMIT_CALCULATOR_PATH,
  ],
  "switch-claude-account-mid-session": [CLAUDE_ACCOUNTS_PATH],
  "two-claude-accounts-chrome": [docsPath("accounts-and-usage"), CLAUDE_ACCOUNTS_PATH],
  "claude-statusline": [STATUSLINE_PATH, TOKEN_USAGE_PATH],
  "codex-statusline": [STATUSLINE_PATH, TOKEN_USAGE_PATH],
  "create-an-automation": [docsPath("automations"), AUTOMATIONS_PATH],
  "automations-that-ask-you-first": [docsPath("automations"), AUTOMATIONS_PATH],
  "connect-iphone": [docsPath("phone"), MOBILE_PATH],
  "claude-code-codex-remote-server": [docsPath("other-computers"), LINUX_HOST_PATH],
  "keep-agents-running-on-server": [
    docsPath("other-computers"),
    MAC_MINI_PATH,
    LINUX_HOST_PATH,
  ],
  "share-terminal-in-browser": [SHARE_TERMINAL_PATH],
  "sync-ignored-files": [MAC_MINI_PATH],
  "stop-mac-sleeping-while-agents-run": [MAC_MINI_PATH],
  "agents-other-computer": [MAC_MINI_PATH, LINUX_HOST_PATH],
  "claude-code-codex-multiple-computers": [
    docsPath("other-computers"),
    MAC_MINI_PATH,
    LINUX_HOST_PATH,
  ],
  "found-a-bug-in-lpm-let-your-agent-fix-it": [FEATURES_PATH, docsPath("agents")],
  "lpm-full-tutorial": [FEATURES_PATH, docsPath("quickstart")],
};

const LABELS = new Map<string, Omit<Reading, "href">>([
  ...FOOTER_GROUPS.flatMap((group) =>
    group.links.map(
      ({ href, label }) => [href, { label, kind: "Guide" }] as const,
    ),
  ),
  ...DOCS_PAGES.map(
    ({ slug, title }) => [docsPath(slug), { label: title, kind: "Docs" }] as const,
  ),
]);

export function lessonReading(lesson: YouTubeLessonId): Reading[] {
  return READING[lesson].map((href) => {
    const entry = LABELS.get(href);
    if (!entry) throw new Error(`No label for ${href}, read on from ${lesson}`);
    return { href, ...entry };
  });
}
