import { DOCS_PATH } from "./links";

type DocsPageEntry = {
  slug: string;
  title: string;
  // The <title>: what the page is about for someone who hasn't seen the docs,
  // where `title` is the short name the sidebar uses.
  searchTitle: string;
  description: string;
  // The website file that holds the page's copy, for "Edit this page".
  source: string;
};

const SECTIONS = "components/config/sections";
const GUIDES = "components/docs/guides";

const GROUPS = [
  {
    title: "Get started",
    pages: [
      {
        slug: "quickstart",
        title: "Quickstart",
        searchTitle: "Quickstart: Two AI Agents in One Project",
        description:
          "From the download to two Claude Code or Codex agents working in one project, in about five minutes and with no account.",
        source: "components/docs/guides/quickstart-guide.tsx",
      },
      {
        slug: "install",
        title: "Install lpm",
        searchTitle: "Install lpm on macOS, Windows or Linux",
        description:
          "Download and install lpm on macOS, Windows or Linux, open your first project, and get past the warnings a beta build can show.",
        source: "components/docs/install-guide.tsx",
      },
      {
        slug: "concepts",
        title: "How lpm is organized",
        searchTitle: "Projects, Services, Actions and Copies Explained",
        description:
          "The eight words lpm is built from: project, service, action, terminal, agent status, copy and worktree, profile, and automation, each pointed out in the window.",
        source: "components/docs/concepts-guide.tsx",
      },
      {
        slug: "ask-your-agent",
        title: "Ask your agent",
        searchTitle: "Configure lpm with Claude Code or Codex",
        description:
          "Configure lpm by asking Claude Code, Codex, Gemini CLI or OpenCode in plain words. The lpm skills teach the agent the config, and lpm checks every change.",
        source: "components/config/ai/agent-section.tsx",
      },
      {
        slug: "editor",
        title: "Editing in the app",
        searchTitle: "Edit a Project's Config as a Form or YAML",
        description:
          "Change a project's config in lpm as a form, as YAML with schema hints, or let AI draft it from your code.",
        source: `${SECTIONS}/editor-section.tsx`,
      },
      {
        slug: "move-from-conductor",
        title: "Move from Conductor",
        searchTitle: "Move from Conductor to lpm",
        description:
          "Open your Conductor workspaces in lpm where they are, turn the setup script and Run actions into lpm services and worktree options, and keep Conductor meanwhile.",
        source: `${GUIDES}/conductor-guide.tsx`,
      },
    ],
  },
  {
    title: "Use the app",
    pages: [
      {
        slug: "agents",
        title: "Agents and status",
        searchTitle: "Run Claude Code and Codex, and See Their Status",
        description:
          "Start Claude Code, Codex or any other agent in a project, read Working, Needs you and Done in the sidebar, and get an alert when one needs you.",
        source: `${GUIDES}/agents-guide.tsx`,
      },
      {
        slug: "chat-view",
        title: "Chat view",
        searchTitle: "Read Claude Code and Codex as a Chat",
        description:
          "Read a Claude Code, Codex or OpenCode tab as a chat instead of a terminal: open each step, answer questions with buttons, and see what an answer cost.",
        source: `${GUIDES}/chat-view-guide.tsx`,
      },
      {
        slug: "todos-and-board",
        title: "To-dos and the board",
        searchTitle: "To-dos and a Board for Your AI Agents",
        description:
          "Save work for later as to-dos, run each with an agent, and follow every agent as a card on the board, in lanes from Up next to Done.",
        source: `${GUIDES}/todos-guide.tsx`,
      },
      {
        slug: "talk",
        title: "Talk",
        searchTitle: "Talk: Start AI Agents by Voice or Text",
        description:
          "Say or type one sentence, check the plan lpm makes of it, and approve: start an agent, message one, run services, save a to-do or ask what's running.",
        source: `${GUIDES}/talk-guide.tsx`,
      },
      {
        slug: "copies-and-worktrees",
        title: "Copies and worktrees",
        searchTitle: "Project Copies and Git Worktrees for Agents",
        description:
          "Give each agent its own folder: duplicate a project or make Git worktrees, hand every copy a task, then keep the result you like and delete the rest.",
        source: `${GUIDES}/copies-guide.tsx`,
      },
      {
        slug: "review-and-git",
        title: "Review and Git",
        searchTitle: "Review Agent Changes, Commit and Open a PR",
        description:
          "Read what an agent changed as one diff, discard what you don't want, commit with an AI-written message, then open a pull request, follow its CI and merge it from lpm.",
        source: `${GUIDES}/review-guide.tsx`,
      },
      {
        slug: "browser-tab",
        title: "Browser tab and sign-ins",
        searchTitle: "Browser Tab and Website Sign-ins for Agents",
        description:
          "Open your app beside its agent, point at what should change, hand over page errors, check phone widths, and let agents sign in to sites without a password.",
        source: `${GUIDES}/browser-tab-guide.tsx`,
      },
      {
        slug: "automations",
        title: "Automations",
        searchTitle: "Automations: Run AI Agents on a Schedule",
        description:
          "Run an agent prompt, a command or an action on a schedule or when something happens, read each run, reply to it, and let it ask you before it decides.",
        source: `${GUIDES}/automations-guide.tsx`,
      },
      {
        slug: "accounts-and-usage",
        title: "Accounts and usage limits",
        searchTitle: "Claude Accounts and Usage Limits",
        description:
          "Add a second Claude account, choose which one each project uses, watch the 5-hour and weekly limits, and switch when one runs low.",
        source: `${GUIDES}/accounts-guide.tsx`,
      },
      {
        slug: "other-computers",
        title: "Other computers and servers",
        searchTitle: "Run Agents on Another Computer or a Server",
        description:
          "Run projects and agents on another computer or a Linux server and drive them from this one, or add a single folder over SSH.",
        source: `${GUIDES}/computers-guide.tsx`,
      },
      {
        slug: "phone",
        title: "lpm Link on your phone",
        searchTitle: "Connect Your iPhone or Android Phone",
        description:
          "Pair lpm Link for iPhone, iPad or Android with your computer, answer an agent from a push or your Apple Watch, and reach home from anywhere.",
        source: `${GUIDES}/phone-guide.tsx`,
      },
    ],
  },
  {
    title: "Configure",
    pages: [
      {
        slug: "project",
        title: "Project",
        searchTitle: "Project File Reference: Root, Name and SSH",
        description:
          "The lpm project file: the folder your code lives in, its name and Claude account, and SSH projects, with a live preview of the app.",
        source: `${SECTIONS}/project-section.tsx`,
      },
      {
        slug: "detection",
        title: "Service detection",
        searchTitle: "How lpm Detects Your Dev Servers",
        description:
          "How lpm finds the dev servers in a folder you add: where it looks, what it recognizes, and how it names services and ports.",
        source: `${SECTIONS}/detection-section.tsx`,
      },
      {
        slug: "services",
        title: "Services",
        searchTitle: "Services: Run Dev Servers Together",
        description:
          "Long-running processes lpm starts and stops together: commands, working folders, ports, env vars, dependsOn, ready checks and crash restarts.",
        source: `${SECTIONS}/services-section.tsx`,
      },
      {
        slug: "actions",
        title: "Actions",
        searchTitle: "Actions: Turn Commands into One-Click Buttons",
        description:
          "One-click buttons for tests, migrations and deploys: confirmations, split buttons, dropdowns, background actions and dynamic labels.",
        source: `${SECTIONS}/actions-section.tsx`,
      },
      {
        slug: "terminals",
        title: "Terminals",
        searchTitle: "Terminals: One-Click Agent, REPL and Log Tabs",
        description:
          "Terminal actions open a tab that stays open: Claude Code, Codex, a REPL or a log tail, one click away in the project toolbar.",
        source: `${SECTIONS}/terminals-section.tsx`,
      },
      {
        slug: "zones",
        title: "Zones",
        searchTitle: "Zones: Group Buttons in the Header or Footer",
        description:
          "Group a project's buttons into framed zones in the header or footer, with rows, positions and sliding layers.",
        source: `${SECTIONS}/zones-section.tsx`,
      },
      {
        slug: "profiles",
        title: "Profiles",
        searchTitle: "Profiles: Start Only the Services You Need",
        description:
          "Named sets of services you pick from the Start menu, so you can boot just the frontend or the whole stack.",
        source: `${SECTIONS}/profiles-section.tsx`,
      },
    ],
  },
  {
    title: "Share",
    pages: [
      {
        slug: "layers",
        title: "Config layers",
        searchTitle: "Share Project Config with .lpm.yml",
        description:
          "How your project file, the repo's .lpm.yml and global config merge, so a team shares one setup while you keep your own tweaks.",
        source: `${SECTIONS}/layers-section.tsx`,
      },
      {
        slug: "global-config",
        title: "Global config",
        searchTitle: "Global Config: Actions for Every Project",
        description:
          "Actions and terminals in ~/.lpm/global.yml show up in every project: what a fresh install writes and what the file can hold.",
        source: `${SECTIONS}/global-section.tsx`,
      },
      {
        slug: "templates",
        title: "Templates",
        searchTitle: "Templates: Reuse Actions Across Projects",
        description:
          "Reuse a set of actions and terminals across some of your projects with templates in ~/.lpm/templates and extends.",
        source: `${SECTIONS}/templates-section.tsx`,
      },
    ],
  },
  {
    title: "Reference",
    pages: [
      {
        slug: "cli",
        title: "lpm CLI",
        searchTitle: "lpm CLI Reference: Every Command and Option",
        description:
          "Every lpm command with its usage, subcommands and options, from the CLI's own help: start and stop projects, read logs, wait on ports, and duplicate.",
        source: "components/docs/cli-reference.tsx",
      },
      {
        slug: "shortcuts",
        title: "Keyboard shortcuts",
        searchTitle: "Keyboard Shortcuts for Mac, Windows and Linux",
        description:
          "Every built-in lpm shortcut and the defaults of the ones you can change, for macOS, Windows and Linux.",
        source: "components/docs/shortcuts-reference.tsx",
      },
    ],
  },
  {
    title: "More",
    pages: [
      {
        slug: "recipes",
        title: "Recipes",
        searchTitle: "Example Configs: Next.js, Monorepo, Tests",
        description:
          "Complete lpm configs to copy: a minimal blog, tests and linting, Next.js with a Node API, dev env vars, and a monorepo.",
        source: `${SECTIONS}/recipes-section.tsx`,
      },
      {
        slug: "path-resolution",
        title: "Path resolution",
        searchTitle: "How root, cwd and ~ Paths Resolve",
        description:
          "How lpm resolves root and cwd, ~ and relative folders, on local and SSH projects.",
        source: `${SECTIONS}/path-section.tsx`,
      },
      {
        slug: "validation",
        title: "Validation",
        searchTitle: "Validate a Config: Errors and Checks",
        description:
          "What lpm config validate checks, and what the app refuses to save or start.",
        source: `${SECTIONS}/validation-section.tsx`,
      },
    ],
  },
] as const satisfies readonly { title: string; pages: readonly DocsPageEntry[] }[];

export type DocsSlug = (typeof GROUPS)[number]["pages"][number]["slug"];
export type DocsPage = DocsPageEntry & { slug: DocsSlug };
export type DocsGroup = { title: string; pages: readonly DocsPage[] };

export const DOCS_GROUPS: readonly DocsGroup[] = GROUPS;
export const DOCS_PAGES: readonly DocsPage[] = DOCS_GROUPS.flatMap((group) => group.pages);

export const docsPath = (slug: DocsSlug): string => `${DOCS_PATH}/${slug}`;

// Every docs page is served as Markdown too: /docs/services at
// /docs/services.md, and /docs at /docs.md.
export const markdownPathOf = (path: string): string =>
  `${path.replace(/\/+$/, "")}.md`;

export function findDocsPage(slug: string): DocsPage | undefined {
  return DOCS_PAGES.find((page) => page.slug === slug);
}

// The single-page /config the docs replaced named its sections by these
// slugs, so old deep links like /config#zones land on the page that took the
// section over. Two sections were named differently.
const LEGACY_ALIASES: Record<string, DocsSlug> = {
  "with-ai": "ask-your-agent",
  reference: "project",
};

export function docsPathForLegacyId(id: string): string | undefined {
  const page = findDocsPage(LEGACY_ALIASES[id] ?? id);
  return page && docsPath(page.slug);
}

export type DocsNeighbor = { href: string; title: string };

const OVERVIEW: DocsNeighbor = { href: DOCS_PATH, title: "Overview" };

export function docsNeighbors(slug: string): {
  previous: DocsNeighbor | null;
  next: DocsNeighbor | null;
} {
  const index = DOCS_PAGES.findIndex((page) => page.slug === slug);
  const toNeighbor = (page: DocsPage | undefined) =>
    page ? { href: docsPath(page.slug), title: page.title } : null;
  return {
    previous: index === 0 ? OVERVIEW : toNeighbor(DOCS_PAGES[index - 1]),
    next: toNeighbor(DOCS_PAGES[index + 1]),
  };
}
