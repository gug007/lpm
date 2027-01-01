import {
  AI_AGENTS_PATH,
  WATCH_PATH,
  WEBSITE_LOGIN_PATH,
  AUTOMATIONS_PATH,
  CHAT_VIEW_PATH,
  CONDUCTOR_ALTERNATIVES_PATH,
  COPY_TEXT_PATH,
  BEST_AGENT_APPS_PATH,
  BEST_TERMINAL_MAC_PATH,
  CHANGELOG_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CODE_SIGNING_PATH,
  CONNECT_AGENTS_PATH,
  DOCS_PATH,
  DOWNLOAD_PATH,
  FEATURES_PATH,
  GIT_TERMINAL_MAC_PATH,
  LESSONS_PATH,
  LIMIT_CALCULATOR_PATH,
  LINUX_HOST_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  MAC_MINI_PATH,
  MAC_TERMINAL_DEVELOPERS_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  PORT_IN_USE_PATH,
  PRIVACY_PATH,
  PROCFILE_PATH,
  PROJECT_SIDEBAR_PATH,
  REVIEW_CHANGES_PATH,
  SECURITY_PATH,
  SHARE_TERMINAL_PATH,
  SKILLS_PATH,
  SSH_TERMINAL_MAC_PATH,
  STACKS_PATH,
  STATS_PATH,
  STATUSLINE_GENERATOR_PATH,
  STATUSLINE_PATH,
  TERMS_PATH,
  TOKEN_USAGE_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
  VS_BASE_PATH,
  VS_SLUGS,
  vsPath,
  WORKTREE_ALTERNATIVE_PATH,
  type VsSlug,
} from "./links";
import { PHONE_APP_LABEL } from "./app-facts";

export type FooterLink = { href: string; label: string };

export type FooterGroup = {
  heading: string;
  links: FooterLink[];
  // The footer opens this group with the pages that compare lpm with another app.
  withComparisons?: boolean;
  // Guide pages, as opposed to the site's own pages; /llms.txt lists them.
  guides?: boolean;
};

export const COMPARE_LABELS: Record<VsSlug, string> = {
  tmux: "tmux",
  cmux: "cmux",
  conductor: "Conductor",
  iterm2: "iTerm2",
  warp: "Warp",
  ghostty: "Ghostty",
  "t3-code": "T3 Code",
};

export const COMPARE_LINKS: FooterLink[] = [
  ...VS_SLUGS.map((slug) => ({
    href: vsPath(slug),
    label: `lpm vs ${COMPARE_LABELS[slug]}`,
  })),
  { href: VS_BASE_PATH, label: "All comparisons" },
];

export const FOOTER_GROUPS: FooterGroup[] = [
  {
    heading: "Terminal",
    guides: true,
    links: [
      { href: BEST_TERMINAL_MAC_PATH, label: "Best terminal for Mac" },
      {
        href: MAC_TERMINAL_DEVELOPERS_PATH,
        label: "Mac terminal for developers",
      },
      {
        href: WINDOWS_TERMINAL_DEVELOPERS_PATH,
        label: "Best terminal for Claude Code on Windows",
      },
      {
        href: LINUX_TERMINAL_DEVELOPERS_PATH,
        label: "Terminal for Linux developers",
      },
      { href: PROJECT_SIDEBAR_PATH, label: "Terminal with a project sidebar" },
      { href: GIT_TERMINAL_MAC_PATH, label: "Git terminal for Mac" },
      { href: SSH_TERMINAL_MAC_PATH, label: "SSH terminal for Mac" },
      { href: SHARE_TERMINAL_PATH, label: "Share a terminal" },
      { href: REVIEW_CHANGES_PATH, label: "Review changes in terminal" },
      { href: PORT_IN_USE_PATH, label: "Port already in use" },
      { href: PROCFILE_PATH, label: "Run a Procfile" },
    ],
  },
  {
    heading: "AI agents",
    guides: true,
    links: [
      {
        href: AI_AGENTS_PATH,
        label: "Best terminal for Claude Code & Codex",
      },
      { href: CHAT_VIEW_PATH, label: "Claude Code & Codex terminal UI" },
      { href: WEBSITE_LOGIN_PATH, label: "Let agents log in to websites" },
      { href: PARALLEL_PATH, label: "Run Claude Code in parallel" },
      { href: AUTOMATIONS_PATH, label: "Schedule Claude Code tasks" },
      { href: WATCH_PATH, label: "AI agents on Apple Watch" },
      { href: CONNECT_AGENTS_PATH, label: "Connect AI agents" },
      { href: LINUX_HOST_PATH, label: "Claude Code on a remote server" },
      { href: MAC_MINI_PATH, label: "Claude Code & Codex on a Mac mini" },
    ],
  },
  {
    heading: "Claude Code tools",
    guides: true,
    links: [
      { href: STATUSLINE_PATH, label: "Statusline customization" },
      { href: STATUSLINE_GENERATOR_PATH, label: "Claude Code statusline generator" },
      { href: TOKEN_USAGE_PATH, label: "Token usage & limits" },
      { href: LIMIT_CALCULATOR_PATH, label: "Claude Code limit calculator" },
      { href: CLAUDE_ACCOUNTS_PATH, label: "Multiple Claude accounts" },
      { href: COPY_TEXT_PATH, label: "Copy text from Claude Code" },
      { href: SKILLS_PATH, label: "Agent skills" },
    ],
  },
  {
    heading: "lpm",
    links: [
      { href: DOWNLOAD_PATH, label: "Download" },
      { href: FEATURES_PATH, label: "All features" },
      { href: STACKS_PATH, label: "Supported stacks" },
      { href: DOCS_PATH, label: "Docs" },
      { href: LESSONS_PATH, label: "Lessons" },
      { href: MOBILE_PATH, label: PHONE_APP_LABEL },
      { href: CHANGELOG_PATH, label: "Changelog" },
      { href: STATS_PATH, label: "Download stats" },
      { href: SECURITY_PATH, label: "Security" },
      { href: CODE_SIGNING_PATH, label: "Code signing policy" },
      { href: PRIVACY_PATH, label: "Privacy" },
      { href: TERMS_PATH, label: "Terms" },
    ],
  },
  {
    heading: "Compare and worktrees",
    guides: true,
    withComparisons: true,
    links: [
      { href: BEST_AGENT_APPS_PATH, label: "Best apps to run agents" },
      { href: CONDUCTOR_ALTERNATIVES_PATH, label: "Conductor alternatives" },
      { href: WORKTREE_ALTERNATIVE_PATH, label: "Git worktree alternative" },
      { href: WORKTREE_AGENTS_PATH, label: "Worktrees for AI agents" },
    ],
  },
];
