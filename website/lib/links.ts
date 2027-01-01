export const SITE_URL = "https://lpm.cx";
export const REPO_SLUG = "gug007/lpm";
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const REPO_API_URL = `https://api.github.com/repos/${REPO_SLUG}`;
export const ALL_RELEASES_URL = `${REPO_URL}/releases`;
export const RELEASES_URL = `${ALL_RELEASES_URL}/latest`;
export const DISCUSSIONS_URL = `${REPO_URL}/discussions`;
export const SPONSORS_URL = "https://github.com/sponsors/gug007";
export const SPONSORS_ENABLED = false;
export const SECURITY_REPORT_URL = `${REPO_URL}/security/advisories/new`;
export const AI_AGENTS_PATH = "/best-terminal-for-claude-code-and-codex";
export const CLAUDE_ACCOUNTS_PATH = "/claude-code-multiple-accounts";
export const DOCS_PATH = "/docs";
export const DOCS_SEARCH_INDEX_PATH = `${DOCS_PATH}/search.json`;
export const DOWNLOAD_PATH = "/download";
export const PROCFILE_PATH = "/procfile";
export const STACKS_PATH = "/stacks";
export const stackPath = (slug: string): string => `${STACKS_PATH}/${slug}`;
export const SECURITY_PATH = "/security";
export const CODE_SIGNING_PATH = "/code-signing";
export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/terms";
export const STATS_PATH = "/stats";
export const CHANGELOG_PATH = "/changelog";
export const LESSONS_PATH = "/lessons";
export const lessonPath = (lesson: string): string => `${LESSONS_PATH}/${lesson}`;
export const DEMO_PATH = "/demo";
export const DEMO_ANCHOR = "#demo";
export const BEST_TERMINAL_MAC_PATH = "/best-terminal-for-mac";
export const MAC_TERMINAL_DEVELOPERS_PATH = "/mac-terminal-for-developers";
export const WINDOWS_TERMINAL_DEVELOPERS_PATH = "/terminal-for-windows-developers";
export const LINUX_TERMINAL_DEVELOPERS_PATH = "/terminal-for-linux-developers";
export const GIT_TERMINAL_MAC_PATH = "/git-terminal-for-mac";
export const SSH_TERMINAL_MAC_PATH = "/ssh-terminal-for-mac";
export const PROJECT_SIDEBAR_PATH = "/terminal-with-project-sidebar";
export const REVIEW_CHANGES_PATH = "/review-changes-in-terminal";
export const CONNECT_AGENTS_PATH = "/connect-ai-agents";
export const WORKTREE_ALTERNATIVE_PATH = "/git-worktree-alternative";
export const WORKTREE_AGENTS_PATH = "/git-worktree-for-ai-agents";
export const LINUX_HOST_PATH = "/run-claude-code-on-a-remote-server";
export const MAC_MINI_PATH = "/run-claude-code-on-a-mac-mini";
export const TOKEN_USAGE_PATH = "/claude-code-codex-token-usage";
export const LIMIT_CALCULATOR_PATH = "/claude-code-limit-calculator";
export const STATUSLINE_PATH = "/claude-code-codex-statusline";
export const STATUSLINE_GENERATOR_PATH = "/claude-code-statusline-generator";
// Opens the generator on that agent's tab.
export const statuslineGeneratorPath = (agent: "claude" | "codex") =>
  `${STATUSLINE_GENERATOR_PATH}#${agent}`;
export const CHAT_VIEW_PATH = "/claude-code-terminal-ui";
export const COPY_TEXT_PATH = "/copy-text-from-claude-code-and-codex";
export const SKILLS_PATH = "/claude-code-codex-skills";
export const MOBILE_PATH = "/mobile";
export const WATCH_PATH = "/agents-on-apple-watch";
export const WEBSITE_LOGIN_PATH = "/claude-code-and-codex-website-login";
export const FEATURES_PATH = "/features";
export const AUTOMATIONS_PATH = "/schedule-claude-code-tasks";
export const PARALLEL_PATH = "/run-claude-code-in-parallel";
export const CONDUCTOR_ALTERNATIVES_PATH = "/conductor-alternatives";
export const BEST_AGENT_APPS_PATH = "/best-apps-to-run-multiple-coding-agents";
export const SHARE_TERMINAL_PATH = "/share-terminal";
export const PORT_IN_USE_PATH = "/port-already-in-use";
export const APP_STORE_URL =
  "https://apps.apple.com/us/app/lpm-link/id6788396977";
export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=cx.lpm.mobile";
// One link for either phone: next.config.ts sends it on to the right store.
export const STORE_LINK_PATH = "/link";
export const STORE_LINK_URL = `${SITE_URL}${STORE_LINK_PATH}`;
export const VS_BASE_PATH = "/vs";
export const VS_SLUGS = [
  "tmux",
  "cmux",
  "conductor",
  "iterm2",
  "warp",
  "ghostty",
  "t3-code",
] as const;
// Cards on the hub with no page of their own there.
export const VS_HUB_ONLY = [
  "foreman",
  "overmind",
  "docker-compose",
  "pm2",
] as const;
export type VsSlug = (typeof VS_SLUGS)[number];
export type VsHubOnlySlug = (typeof VS_HUB_ONLY)[number];
export const vsPath = (slug: VsSlug): string => `${VS_BASE_PATH}/${slug}`;
// Where they are covered instead, which is where their old URLs lead: the
// Procfile page, except for Docker Compose, which has its card.
export const hubOnlyPath = (slug: VsHubOnlySlug): string =>
  `${slug === "docker-compose" ? VS_BASE_PATH : PROCFILE_PATH}#${slug}`;
export const TELEGRAM_URL = "https://t.me/lpm_desktop";
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@lpmcx";
export const TIKTOK_URL = "https://www.tiktok.com/@lpm06557";
export const MAKER_X_URL = "https://x.com/gurgenabagyan";
export const MAKER_LINKEDIN_URL = "https://www.linkedin.com/in/gug007/";
export const VOICETOTEXT_URL = "https://voicetotext.cc";

export function releaseAsset(filename: string): string {
  return `${RELEASES_URL}/download/${filename}`;
}

export const THEME_STORAGE_KEY = "lpm-site-theme";
