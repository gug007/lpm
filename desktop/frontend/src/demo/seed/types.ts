// The sample data the demo backend serves. Everything a seeded project shows
// (sidebar, header buttons, services, Git, files, open agent tabs) is derived
// from one SeedProject, so no two views of it can disagree.

import type { AICLI, ActionAppInfo, ActionPopupInfo, PrCheck, PrReview, ProfileInfo, ReviewThread } from "../../types";
import type { PullStack } from "../../pullStacks";
import type { OtherSkill, SkillSource } from "../../lpmCommands";
import type { AgentRun, Todo } from "../../conversation/types";

export type AgentKind = AICLI;

export type AgentStep =
  // `words`, for what the Conversation view shows of it ("Thought for 12s"):
  // without them it's a pause too short to show.
  | { kind: "thinking"; words?: string; secs?: number }
  // `signin`: an `lpm signin` the turn holds on until the person answers it.
  | { kind: "tool"; label: string; arg: string; result: string; todos?: Todo[]; agent?: AgentRun; signin?: { url: string; reason: string } }
  | { kind: "text"; text: string; style?: "default" | "muted" };

// A proposal an agent left on the table; answering yes carries it out.
export type ReplyIntent = "fix" | "add" | "refactor" | "docs" | "deploy";

// What an agent knows about the project it runs in, so a Go service doesn't get
// answers about a Next.js app.
export interface ReplyContext {
  manifest: string;
  manifestLines: string;
  readmeLines: string;
  sourceGlob: string;
  sourceMatches: string;
  overview: string;
  flows: string;
  testCmd: string;
  testResult: string;
  testSummary: string;
  focusFile: string;
  focusLines: string;
  focusArea: string;
  hotspotDir: string;
  deployFile: string;
  deployLines: string;
  deployCmd: string;
  draftFile: string;
  wireTarget: string;
}

export type LineColor = "default" | "muted" | "green" | "cyan" | "yellow" | "red" | "magenta";

// One line of output, `at` ms after its command starts.
export interface SeedLine {
  text: string;
  color?: LineColor;
  at: number;
}

export interface SeedService {
  name: string;
  cmd: string;
  port?: number;
  env?: Record<string, string>;
  dependsOn?: string[];
  log: SeedLine[];
  // Printed again and again once the log has played, like a dev server's requests.
  loop?: { line: Omit<SeedLine, "at">; everyMs: number };
}

// A turn an agent works through: the prompt and the steps it streams back.
export interface AgentTask {
  prompt: string;
  steps: AgentStep[];
  // Keeps the turn busy after its steps, the way a long task does.
  keepBusy?: boolean;
}

export interface SeedAction {
  name: string;
  label: string;
  emoji?: string;
  color?: string;
  cmd: string;
  // "" is the header, "footer" the row by the branch switcher, anything else
  // the zone of that name.
  display: string;
  // "terminal" opens a tab running cmd, "background" runs it behind a progress
  // card, "command" types it into the focused terminal; "" runs it and shows
  // its output; "app" opens its page in a tab of its own.
  type: "terminal" | "background" | "command" | "app" | "";
  confirm?: boolean;
  // As a config sets them; seeded buttons keep the order they're declared in.
  position?: number;
  layer?: string;
  primary?: string;
  reuse?: boolean;
  prompt?: string;
  cwd?: string;
  env?: Record<string, string>;
  children?: SeedAction[];
  output?: SeedLine[];
  durationMs?: number;
  // For an agent action: the task this project's tour types into it, and the
  // reply that prompt gets.
  task?: AgentTask;
  popup?: ActionPopupInfo;
  app?: ActionAppInfo;
  // What its popup card or mini app tab shows: the page and the data its
  // command would print.
  page?: SeedPage;
}

export interface SeedPage {
  html: string;
  data: unknown;
}

// The branch's open pull request. Checks still running pass this long after
// the footer first asks about it.
export interface SeedPullRequest {
  number: number;
  title: string;
  url: string;
  base: string;
  // `secs`: how long a passed check took, or how long a running one has been at it.
  checks: (Pick<PrCheck, "name" | "workflow"> & { state: "pass" | "pending"; secs?: number })[];
  passAfterMs: number;
  review?: PrReview;
  // Review comments still open on it.
  threads?: ReviewThread[];
}

/** One of the repository's open pull requests, for the Pull requests tab. */
export interface SeedOpenPull {
  number: number;
  title: string;
  author: string;
  branch: string;
  ageMs: number;
  checks: { failed: number; pending: number; passed: number };
  openComments: number;
  files: SeedChange[];
  isDraft?: boolean;
  fromFork?: boolean;
  reviewRequested?: boolean;
  mine?: boolean;
  // Built on another, or has one built on it.
  stack?: PullStack;
  // Its description, as Markdown.
  body?: string;
  review?: PrReview;
}

export type SeedProfile = ProfileInfo;

export interface SeedBranch {
  name: string;
  // "origin" for a remote-tracking branch.
  remote?: string;
  ageMs: number;
  // How many of its commits are only here, and the newest one's message.
  onlyHere?: { count: number; newest: string };
}

export interface SeedChange {
  path: string;
  status: "modified" | "added" | "deleted";
  // The file at HEAD ("" when added) and in the working tree ("" when deleted).
  original: string;
  modified: string;
}

// What an agent changed in its last turn, each file as the turn found and left it.
export interface SeedTurn {
  agent: AgentKind;
  agoMs: number;
  files: SeedChange[];
}

export interface SeedIssue {
  number: number;
  title: string;
  author: string;
  labels: string[];
  body: string;
  comments: { author: string; body: string }[];
}

export interface SeedGit {
  branch: string;
  upstream: boolean;
  ahead: number;
  behind: number;
  branches: SeedBranch[];
  changes: SeedChange[];
  lastTurn?: SeedTurn;
  pr?: SeedPullRequest;
  // The repository's open pull requests, this branch's own among them.
  pulls?: SeedOpenPull[];
  // The repository's open issues, and the one this branch was started from.
  issues?: SeedIssue[];
  issue?: number;
}

// An agent tab already open when the project is first shown.
export interface SeedSession {
  kind: AgentKind;
  task: AgentTask;
  state: "done" | "waiting" | "running";
  // How long ago the turn started ("done": how long it took).
  ageMs: number;
  // For "running": how many of the task's steps are already out.
  shown?: number;
  // For "waiting": what answering it carries out.
  answer?: { intent?: ReplyIntent; steps: AgentStep[] };
}

export interface SeedProject {
  name: string;
  label?: string;
  about?: string;
  root: string;
  services: SeedService[];
  actions: SeedAction[];
  profiles: SeedProfile[];
  git: SeedGit;
  // Every file by path from the root. Changed files hold their working-tree text.
  files: Record<string, string>;
  reply: ReplyContext;
  session?: SeedSession;
}

// A folder the Local Folder picker can hand out, and what lpm detects in it.
export interface SeedFolder {
  name: string;
  files: Record<string, string>;
  services: SeedService[];
  // Another dev tool's file in the folder and the services it lists.
  toolSetup?: SeedToolSetup;
  actions?: SeedAction[];
  profiles?: SeedProfile[];
  git?: SeedGit;
  reply?: ReplyContext;
}

export interface SeedToolSetup {
  file: string;
  tool: string;
  services: SeedService[];
}

export interface SeedSshHost {
  alias: string;
  host: string;
  user: string;
  port: number;
}

export interface Seed {
  projects: SeedProject[];
  // Handed out in turn by Local Folder, after the ones a tour asks for.
  folders: SeedFolder[];
  sshHosts: SeedSshHost[];
  // Shapes the Automations, Usage and Stats views read, as the real commands
  // return them.
  jobs: unknown[];
  // `job_history` by job id.
  jobHistory?: Record<string, unknown[]>;
  usage: { limits: unknown; accountsStatus?: unknown; accountUsage: unknown; codexAccounts?: unknown };
  // `omit` leaves projects out of the breakdowns, as a tour leaves them out of the sidebar.
  stats: (days: number, omit?: readonly string[]) => unknown;
  // The recap of the week or month starting `week`, as `weekly_recap` returns it.
  recap: (week: string, period: "week" | "month") => unknown;
  // lpm skills: the global list, and the list every seeded project starts with.
  lpmCommands?: {
    global: SeedLpmCommand[];
    project: SeedLpmCommand[];
    others?: SeedOtherSkills;
    // Where the global others came from, as the Mac would say.
    sources?: SkillSource[];
    // What the newer version of one with an update has.
    newer?: Record<string, SeedNewerSkill>;
  };
  // Notes a project starts with in its "General" chat, oldest first.
  notes?: Record<string, string[]>;
  // The sessions in a project's shared memory.
  memory?: Record<string, SeedMemory[]>;
}

export interface SeedMemory {
  name: string;
  content: string;
  hoursAgo: number;
}

export interface SeedNewerSkill {
  preview: string;
  others: string[];
  url: string;
}

// Skills not made in lpm, by list.
export interface SeedOtherSkills {
  global: OtherSkill[];
  project: OtherSkill[];
}

export interface SeedLpmCommand {
  name: string;
  folder: string | null;
  description: string;
  body: string;
  // How often it ran, the last time this long (ms) before the demo loaded.
  runs?: number;
  ranAgo?: number;
  // The projects that have it, for one of the project's own; every one unless named.
  only?: string[];
}
