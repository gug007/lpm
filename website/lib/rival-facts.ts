export type RivalSource = { href: string; label: string };

type RivalFacts = {
  checked: string;
  sources: RivalSource[];
  [fact: string]: string | RivalSource[];
};

// What other tools charge and ship changes without notice, so every such fact
// the site repeats lives here with the day it was last read from its source.
// Re-read the sources, then move `checked` forward, in the same change.
export const CMUX_FACTS = {
  checked: "2026-12-30",
  sources: [
    {
      href: "https://cmux.com/docs/getting-started",
      label: "cmux's documentation",
    },
    {
      href: "https://cmux.com/docs/configuration",
      label: "its configuration reference",
    },
    { href: "https://cmux.com/pricing", label: "its pricing page" },
    {
      href: "https://github.com/manaflow-ai/cmux",
      label: "the cmux repository",
    },
    {
      href: "https://apps.apple.com/us/app/cmux/id6783338052",
      label: "its App Store page",
    },
    { href: "https://cmux.com/tui", label: "its cmux TUI page" },
    {
      href: "https://files.cmux.com/cmux-tui/latest/manifest.json",
      label: "its list of cmux TUI downloads",
    },
  ],
  platforms: "macOS; a separate terminal version also on Linux",
  price: "$0, paid plans from $15 a month",
  devServers: "you script it in cmux.json",
  cloud: "on paid plans, from $15 a month",
  license: "GPL-3.0-or-later, commercial terms on request",
  cheapestPlan: "$15 a month",
  paidPlansAdd: "cloud VMs",
  phoneApp:
    "an iPhone and iPad app in beta, on the App Store, with the $50-a-month Pro plan",
  phonePlan: "$50 a month",
} satisfies RivalFacts;

export const CONDUCTOR_FACTS = {
  checked: "2026-12-26",
  sources: [
    {
      href: "https://www.conductor.build/docs/installation",
      label: "Conductor's install guide",
    },
    {
      href: "https://www.conductor.build/docs/reference/scripts",
      label: "its scripts reference",
    },
    {
      href: "https://www.conductor.build/docs/reference/environment-variables",
      label: "its workspace variables",
    },
    {
      href: "https://www.conductor.build/docs/reference/files-to-copy",
      label: "its Files to copy page",
    },
    {
      href: "https://www.conductor.build/docs/reference/diff-viewer",
      label: "its diff viewer docs",
    },
    { href: "https://www.conductor.build/docs/cloud/faq", label: "its Cloud FAQ" },
    { href: "https://www.conductor.build/docs/api", label: "its API docs" },
    { href: "https://www.conductor.build/changelog", label: "its changelog" },
    {
      href: "https://www.conductor.build/announcement",
      label: "the joining-Meta announcement",
    },
    { href: "https://www.conductor.build/", label: "its homepage" },
  ],
  agents: "Claude Code, Codex, Cursor, OpenCode, Muse Code and Antigravity",
  cloudPlans: "Pro, Teams and Enterprise",
  latestRelease: "0.107.2 in December 2026",
  platforms: "macOS",
  price: "$0 for the app; its site lists no prices for paid plans",
  devServers: "Run actions you write",
  cloud: "on paid plans",
} satisfies RivalFacts;

export const ORCA_FACTS = {
  checked: "2026-12-26",
  sources: [
    { href: "https://orca.dev/download", label: "Orca's download page" },
    {
      href: "https://orca.dev/docs/model/orca-yaml",
      label: "its orca.yaml reference",
    },
    {
      href: "https://orca.dev/docs/ways-to-run",
      label: "its ways to run page",
    },
    { href: "https://orca.dev/docs/mobile", label: "its mobile docs" },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0",
  phoneApp: "free, in beta, iPhone, iPad and Android",
  devServers: "commands you list in orca.yaml",
  license: "MIT",
} satisfies RivalFacts;

// Formerly Superset.
export const PARADEV_FACTS = {
  checked: "2026-12-29",
  sources: [
    { href: "https://paradev.com/pricing", label: "Paradev's pricing page" },
    { href: "https://docs.paradev.com/mobile", label: "its mobile docs" },
    {
      href: "https://docs.paradev.com/terminal-scripts",
      label: "its terminal scripts docs",
    },
    { href: "https://paradev.com/", label: "its platform FAQ" },
  ],
  platforms: "macOS, Linux",
  price: "$0, or $20 a month for Pro",
  phoneApp: "iPhone, iPad and Android, with Pro",
  devServers: "a Run script you write",
  cloud: "on paid plans, from $20 a month per person",
  license: "MIT",
} satisfies RivalFacts;

export const SOLO_FACTS = {
  checked: "2026-12-16",
  sources: [
    { href: "https://soloterm.com/", label: "Solo's homepage and FAQ" },
    {
      href: "https://soloterm.com/docs/projects/solo-yml",
      label: "its solo.yml docs",
    },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0 up to 4 projects, then $99 a year",
  devServers: "finds them in the folder",
} satisfies RivalFacts;

export const NIMBALYST_FACTS = {
  checked: "2026-12-29",
  sources: [
    {
      href: "https://nimbalyst.com/open-source/",
      label: "Nimbalyst's open source page",
    },
    { href: "https://nimbalyst.com/download/", label: "its download page" },
    {
      href: "https://nimbalyst.com/docs/mobile/mobile-app/",
      label: "its mobile docs",
    },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0",
  phoneApp: "free, iPhone and iPad",
  license: "MIT",
} satisfies RivalFacts;

// The open-source desktop app. Emdash 2.0, its cloud successor for teams, has a
// waitlist and no prices yet.
export const EMDASH_CLASSIC_FACTS = {
  checked: "2026-12-29",
  sources: [
    { href: "https://emdash.com/classic", label: "the Emdash Classic page" },
    {
      href: "https://emdash.com/docs/project-config",
      label: "its project config docs",
    },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0",
  devServers: "a run script you write",
  license: "Apache-2.0",
} satisfies RivalFacts;

export const PANE_FACTS = {
  checked: "2026-12-26",
  sources: [
    { href: "https://runpane.com/", label: "Pane's homepage" },
    { href: "https://runpane.com/pricing", label: "its pricing page" },
    {
      href: "https://github.com/greenfield-inc/Pane",
      label: "the Pane repository",
    },
    {
      href: "https://github.com/greenfield-inc/Pane/blob/main/docs/IMPORTING_FROM_ANOTHER_TOOL.md",
      label: "its guide to importing from another tool",
    },
  ],
  platforms: "Windows (x64, ARM64), macOS, Linux and WSL",
  price: "$0",
  phoneApp: "free, iPhone and Android",
  devServers: "a run script you write, with ten ports per Pane",
  license: "AGPL-3.0",
} satisfies RivalFacts;

export const T3_CODE_FACTS = {
  checked: "2026-12-26",
  sources: [
    { href: "https://t3.codes/", label: "T3 Code's homepage" },
    {
      href: "https://github.com/pingdotgg/t3code",
      label: "the T3 Code repository",
    },
    {
      href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/t3-json.md",
      label: "its t3.json reference",
    },
    {
      href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/thread-sidebar.md",
      label: "its threads guide",
    },
    {
      href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/install.md",
      label: "its install guide",
    },
    {
      href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/mobile-notifications.md",
      label: "its mobile notifications page",
    },
  ],
  latestRelease: "0.1.18 on December 26, 2026",
  platforms: "macOS, Windows, Linux",
  price: "$0",
  phoneApp: "free, iPhone, iPad and Android",
  devServers: "actions you list in t3.json",
  license: "MIT",
} satisfies RivalFacts;

export const WARP_FACTS = {
  checked: "2026-12-23",
  sources: [
    { href: "https://www.warp.dev/pricing", label: "Warp's pricing page" },
    {
      href: "https://docs.warp.dev/getting-started/quickstart/installation-and-setup/",
      label: "its install guide",
    },
    {
      href: "https://docs.warp.dev/terminal/windows/tab-configs/",
      label: "its Tab Configs docs",
    },
    {
      href: "https://docs.warp.dev/agents/cli-agents/overview/",
      label: "its coding agent docs",
    },
    {
      href: "https://docs.warp.dev/agents/cli-agents/remote-control/",
      label: "its Remote Control docs",
    },
    {
      href: "https://docs.warp.dev/code/git-worktrees/",
      label: "its Git worktree docs",
    },
    {
      href: "https://github.com/warpdotdev/warp",
      label: "the Warp repository",
    },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0, plans with AI usage from $20 a month",
  cheapestPlan: "$20 a month",
  license: "AGPL-3.0, with its interface crates under MIT",
} satisfies RivalFacts;

export const GHOSTTY_FACTS = {
  checked: "2026-12-23",
  sources: [
    {
      href: "https://ghostty.org/docs/features",
      label: "Ghostty's feature list",
    },
    {
      href: "https://ghostty.org/docs/install/binary",
      label: "its install page",
    },
    {
      href: "https://ghostty.org/docs/install/release-notes/1-4-0",
      label: "the 1.4.0 release notes",
    },
    {
      href: "https://ghostty.org/docs/config/reference",
      label: "its configuration reference",
    },
    {
      href: "https://github.com/ghostty-org/ghostty",
      label: "the Ghostty repository",
    },
  ],
  license: "MIT",
  latestRelease: "1.4.0 on October 27, 2026",
} satisfies RivalFacts;

export const WINDOWS_TERMINAL_FACTS = {
  checked: "2026-12-30",
  sources: [
    {
      href: "https://learn.microsoft.com/en-us/windows/whats-new/windows-11-overview",
      label: "Microsoft's Windows 11 overview",
    },
    {
      href: "https://learn.microsoft.com/en-us/windows/terminal/customize-settings/profile-advanced",
      label: "Windows Terminal's bell settings",
    },
    {
      href: "https://github.com/microsoft/terminal",
      label: "the Windows Terminal repository",
    },
  ],
  platforms: "Windows 10 and 11, x64 and ARM64",
  price: "$0",
  license: "MIT",
} satisfies RivalFacts;

// Microsoft's experimental fork of Windows Terminal, a separate app.
export const INTELLIGENT_TERMINAL_FACTS = {
  checked: "2026-12-30",
  sources: [
    {
      href: "https://github.com/microsoft/intelligent-terminal",
      label: "the Intelligent Terminal repository",
    },
    {
      href: "https://devblogs.microsoft.com/commandline/intelligent-terminal-v0-3-a-new-way-to-see-and-manage-your-tabs-and-agents/",
      label: "Microsoft's post on its sidebar",
    },
  ],
  platforms: "Windows 10 and 11, x64 and ARM64",
  price: "$0",
  license: "MIT",
} satisfies RivalFacts;

export const WEZTERM_FACTS = {
  checked: "2026-12-30",
  sources: [
    {
      href: "https://wezterm.org/install/windows.html",
      label: "WezTerm's Windows install page",
    },
    { href: "https://wezterm.org/changelog.html", label: "its changelog" },
    {
      href: "https://wezterm.org/config/lua/window-events/bell.html",
      label: "its bell event docs",
    },
    {
      href: "https://wezterm.org/config/lua/config/notification_handling.html",
      label: "its notification docs",
    },
    {
      href: "https://github.com/wezterm/wezterm",
      label: "the WezTerm repository",
    },
  ],
  platforms: "Windows 10 and 11, x64",
  price: "$0",
  license: "MIT",
  latestRelease: "from February 2024",
} satisfies RivalFacts;

export const PASEO_FACTS = {
  checked: "2026-12-26",
  sources: [
    { href: "https://paseo.sh/", label: "Paseo's homepage and FAQ" },
    { href: "https://paseo.sh/docs/worktrees", label: "its worktree docs" },
    {
      href: "https://github.com/getpaseo/paseo",
      label: "the Paseo repository",
    },
  ],
  platforms: "macOS, Windows, Linux",
  price: "$0",
  phoneApp: "free, iPhone, iPad and Android",
  devServers: "services you list in paseo.json",
  license: "Apache-2.0",
} satisfies RivalFacts;

// The desktop app. Herdr TUI, the original terminal program, is separate.
export const HERDR_FACTS = {
  checked: "2026-12-26",
  sources: [
    { href: "https://herdr.dev/", label: "Herdr's homepage and FAQ" },
    { href: "https://herdr.dev/mobile/", label: "its phone app page" },
    {
      href: "https://github.com/herdrdev/herdr-app",
      label: "the Herdr repository",
    },
  ],
  platforms: "macOS (Apple silicon), Windows, Linux",
  price: "$0",
  phoneApp: "free, iPhone, iPad and Android",
  license: "Apache-2.0",
} satisfies RivalFacts;

export const CLAUDE_SQUAD_FACTS = {
  checked: "2026-12-26",
  sources: [
    {
      href: "https://github.com/smtg-ai/claude-squad",
      label: "the Claude Squad repository",
    },
  ],
  platforms: "macOS, Linux (needs tmux)",
  price: "$0",
  license: "AGPL-3.0",
  latestRelease: "1.0.20 on August 20, 2026",
} satisfies RivalFacts;

export const ONEPASSWORD_CLAUDE_FACTS = {
  checked: "2026-12-10",
  sources: [
    {
      href: "https://support.1password.com/1password-claude/",
      label: "1Password's setup guide for Claude",
    },
    {
      href: "https://support.1password.com/1password-claude-security/",
      label: "its security page",
    },
  ],
  worksWith: "the Claude desktop app and Claude in Chrome",
  platforms: "a Mac",
  needs: "a paid Claude plan and the 1Password app and browser extension",
} satisfies RivalFacts;

export const CLAUDE_IN_CHROME_FACTS = {
  checked: "2026-12-10",
  sources: [
    {
      href: "https://code.claude.com/docs/en/chrome",
      label: "Claude Code's Chrome guide",
    },
  ],
  atLogin: "pauses at a login page or CAPTCHA and asks you to handle it yourself",
} satisfies RivalFacts;

const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const checkedLabel = (iso: string): string =>
  dateFmt.format(new Date(`${iso}T00:00:00Z`));
