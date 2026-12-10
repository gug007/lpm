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
  checked: "2026-11-29",
  sources: [
    { href: "https://cmux.com/docs", label: "cmux's documentation" },
    {
      href: "https://cmux.com/docs/configuration",
      label: "its configuration reference",
    },
    { href: "https://cmux.com/pricing", label: "its pricing page" },
    {
      href: "https://github.com/manaflow-ai/cmux",
      label: "the cmux repository",
    },
  ],
  license: "GPL-3.0-or-later, commercial terms on request",
  cheapestPlan: "$15 a month",
  paidPlansAdd: "cloud VMs",
  phoneApp: "an iOS app in beta on TestFlight, early access with the Pro plan",
} satisfies RivalFacts;

export const CONDUCTOR_FACTS = {
  checked: "2026-12-08",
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
  latestRelease: "0.104.0 on December 4, 2026",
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
