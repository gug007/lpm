import {
  HERDR_FACTS,
  INTELLIGENT_TERMINAL_FACTS,
  type RivalSource,
  WEZTERM_FACTS,
  WINDOWS_TERMINAL_FACTS,
} from "@/lib/rival-facts";

// Every page the facts here were read on, the day in TERMINALS_CHECKED.
export const TERMINAL_SOURCES: RivalSource[] = [
  {
    href: "https://code.claude.com/docs/en/setup",
    label: "Claude Code's setup guide",
  },
  {
    href: "https://code.claude.com/docs/en/terminal-config",
    label: "its terminal guide",
  },
  {
    href: "https://code.claude.com/docs/en/hooks",
    label: "its notification timing",
  },
  { href: "https://code.claude.com/docs/en/agent-view", label: "its agent view" },
  { href: "https://code.claude.com/docs/en/worktrees", label: "its worktree docs" },
  {
    href: "https://code.claude.com/docs/en/troubleshooting",
    label: "its troubleshooting page",
  },
  {
    href: "https://learn.chatgpt.com/docs/windows/windows-sandbox",
    label: "Codex's Windows sandbox docs",
  },
  { href: "https://learn.chatgpt.com/docs/windows/wsl", label: "its WSL page" },
  {
    href: "https://learn.chatgpt.com/docs/config-file/config-advanced",
    label: "its notification settings",
  },
  ...WINDOWS_TERMINAL_FACTS.sources,
  ...INTELLIGENT_TERMINAL_FACTS.sources,
  { href: "https://www.warp.dev/download", label: "Warp's download page" },
  {
    href: "https://docs.warp.dev/getting-started/quickstart/installation-and-setup/",
    label: "its install guide",
  },
  {
    href: "https://docs.warp.dev/getting-started/supported-shells/",
    label: "its supported shells",
  },
  {
    href: "https://docs.warp.dev/agents/capabilities/agent-notifications/",
    label: "its notification docs",
  },
  {
    href: "https://docs.warp.dev/terminal/windows/tab-configs/",
    label: "its Tab Configs docs",
  },
  {
    href: "https://docs.warp.dev/agents/cli-agents/claude-code/",
    label: "its Claude Code setup",
  },
  { href: "https://www.warp.dev/pricing", label: "its pricing page" },
  ...WEZTERM_FACTS.sources,
  {
    href: "https://runpane.com/docs/windows-and-wsl",
    label: "Pane's Windows and WSL docs",
  },
  { href: "https://runpane.com/docs/download", label: "its install docs" },
  { href: "https://runpane.com/docs/notify", label: "its approvals docs" },
  { href: "https://runpane.com/docs/security", label: "its security page" },
  { href: "https://runpane.com/docs/chat-tabs", label: "its chat tabs docs" },
  {
    href: "https://github.com/greenfield-inc/Pane/blob/main/docs/KEEP_RUNNING.md",
    label: "its guide to quitting",
  },
  { href: "https://runpane.com/docs/configuration", label: "its run script docs" },
  { href: "https://orca.dev/docs/install", label: "Orca's install guide" },
  { href: "https://orca.dev/docs/terminal", label: "its terminal docs" },
  { href: "https://orca.dev/docs/wsl-hosts", label: "its WSL docs" },
  {
    href: "https://orca.dev/docs/model/agents-sessions",
    label: "its agent status docs",
  },
  { href: "https://orca.dev/docs/notifications", label: "its notification docs" },
  {
    href: "https://orca.dev/docs/model/session-restore",
    label: "its session docs",
  },
  {
    href: "https://github.com/stablyai/orca#signed-builds",
    label: "its signing note",
  },
  ...HERDR_FACTS.sources.filter(({ href }) => !href.endsWith("/mobile/")),
  { href: "https://herdr.dev/security/", label: "its security page" },
  {
    href: "https://github.com/herdrdev/herdr-core",
    label: "the herdr-core repository",
  },
  { href: "https://t3.codes/docs/install", label: "T3 Code's install guide" },
  { href: "https://t3.codes/docs/terminal", label: "its terminal docs" },
  {
    href: "https://t3.codes/docs/permission-modes",
    label: "its permission docs",
  },
  { href: "https://t3.codes/docs/thread-sidebar", label: "its thread docs" },
  { href: "https://t3.codes/docs/remote-access", label: "its remote access docs" },
  {
    href: "https://github.com/pingdotgg/t3code",
    label: "the T3 Code repository",
  },
];
