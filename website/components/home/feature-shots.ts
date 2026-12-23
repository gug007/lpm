export type FeatureShot = {
  alt: string;
  // The part a phone keeps in view, where the picture is cropped to stay readable.
  focus: string;
};

export const FEATURE_SHOTS = {
  services: {
    alt: "A folder just added to lpm, with a note that it found one service, web, on port 3000",
    focus: "100% 100%",
  },
  profiles: {
    alt: "The menu beside Start, listing the default, full and frontend profiles above each service",
    focus: "100% 0%",
  },
  actions: {
    alt: "Command buttons across the top of a project, with a Run Tests result showing 9 tests passed",
    focus: "62% 0%",
  },
  output: {
    alt: "Tabs for web on port 3000 and api on port 3001, with both services’ live output below",
    focus: "0% 0%",
  },
  "side-by-side": {
    alt: "Two projects open next to each other, one running its dev server and one with Claude Code",
    focus: "62% 0%",
  },
  agents: {
    alt: "The model and level picker for a Claude Code session",
    focus: "68% 100%",
  },
  waiting: {
    alt: "The sidebar with one agent working, one finished and one waiting for an answer",
    focus: "0% 0%",
  },
  composer: {
    alt: "Typing @bill in the composer offers a saved session, a changed file, a branch and a pull request",
    focus: "100% 100%",
  },
  duplicates: {
    alt: "The Duplicate dialog set to three parallel runs, each with its own name and model",
    focus: "20% 0%",
  },
  copies: {
    alt: "The Duplicate dialog making two copies of a project",
    focus: "10% 0%",
  },
  memory: {
    alt: "The Memory menu, with Remember this conversation above four saved sessions",
    focus: "28% 100%",
  },
  accounts: {
    alt: "Settings listing the main Claude login with Work, Personal and Client accounts",
    focus: "18% 0%",
  },
  statusline: {
    alt: "The Claude Code status line settings, with Clean, Minimalistic, Modern and Custom layouts",
    focus: "18% 0%",
  },
  review: {
    alt: "Every uncommitted change in one diff, with the three changed files listed beside it",
    focus: "8% 0%",
  },
  commit: {
    alt: "The Commit dialog with a message, three changed files, and Commit and Push in the menu",
    focus: "46% 100%",
  },
  ci: {
    alt: "The checks on pull request 42: build and test running, lint passed",
    focus: "22% 100%",
  },
  merge: {
    alt: "Pull request 42 with two review comments to answer and a Merge when checks pass button",
    focus: "0% 50%",
  },
  files: {
    alt: "The Files tab with a changed file open beside the project’s file tree",
    focus: "72% 0%",
  },
  automations: {
    alt: "Five automations with when each one runs, what its last run did, and one asking a question",
    focus: "6% 0%",
  },
  stats: {
    alt: "Token use over 30 days for Claude Code and Codex, with estimated cost and a daily chart",
    focus: "6% 0%",
  },
  skills: {
    alt: "The Skills tab with the project’s and your own skills in folders, and one open for editing",
    focus: "4% 0%",
  },
  cli: {
    alt: "A terminal running lpm list and lpm status, which print each project’s services and agents",
    focus: "0% 0%",
  },
  phone: {
    alt: "The phone app’s project list and a live Claude Code session, beside an Apple Watch with two requests",
    focus: "4% 50%",
  },
  ssh: {
    alt: "Adding an SSH project, with the servers from the computer’s SSH settings to pick from",
    focus: "42% 0%",
  },
  computers: {
    alt: "The Another computer screen, where a Mac is allowed to be controlled or another one is added",
    focus: "42% 0%",
  },
  linux: {
    alt: "Setting up a Linux host from ubuntu@build-01, with the option to install lpm on the server",
    focus: "50% 100%",
  },
} satisfies Record<string, FeatureShot>;

export type FeatureShotId = keyof typeof FEATURE_SHOTS;
