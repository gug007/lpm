import type { ComposerValue } from "./components/composerEditor";
import type { ComposerAction } from "./store/composerActions";
import type { TerminalMemoryRef } from "./terminalMemory";
import type { ModelPick } from "./agentModelSwitch";
import type { AgentSessionRef } from "./agentSession";
import { catalogModel, catalogModels, effortOption, LOCAL_MACHINE } from "./agentModelCatalog";

export interface ServiceInfo {
  name: string;
  // What runs on this computer: `cmd`, or this system's own command.
  cmd: string;
  // `cmd` as written, when this computer runs its own command instead.
  configCmd?: string;
  cmdMacos?: string;
  cmdLinux?: string;
  cmdWindows?: string;
  cwd: string;
  // The port this project runs it on: in a copy with its own ports, moved.
  port: number;
  // `port` as written, when a copy runs it on its own port instead.
  configPort?: number;
  portConflict?: ActionPortConflict;
  env?: Record<string, string>;
  dependsOn?: string[];
  ready?: ServiceReady;
  // Set on a started service whose command has ended (crashed, exited, or was
  // stopped in its pane) while its tab stays. `exitCode` is null when the shell
  // gave none.
  exited?: boolean;
  exitCode?: number | null;
  // Set to start again when it crashes.
  restart?: boolean;
  // On a crashed service lpm is about to start again: when, and which try.
  restarting?: ServiceRestarting;
  // On a crashed service lpm stopped starting again, after this many tries.
  gaveUpAfter?: number;
  // Set on a started service its ready checks still hold: "waiting" for the
  // services in `waitingFor`, "starting" until its own check passes, or
  // "notReady" once that check timed out (`readyError` says how).
  readiness?: ServiceReadiness;
  waitingFor?: string[];
  readyError?: string;
}

// `at` is on the clock of the computer that runs the service, `wait` is how
// many seconds it waits in all.
export interface ServiceRestarting {
  at: number;
  wait: number;
  try: number;
  of: number;
}

export type ServiceReadiness = "waiting" | "starting" | "notReady";

// A service's `ready` check as the app read it. `port: 0` is the service's
// own port; "invalid" is a check the app couldn't use (`error` says why).
export type ServiceReady =
  | { kind: "port"; port: number; timeout: number }
  | { kind: "url"; url: string; timeout: number }
  | { kind: "log"; log: string; timeout: number }
  | { kind: "invalid"; error: string };

export interface ProfileInfo {
  name: string;
  services: string[];
}

export type ActionType = "terminal" | "background" | "command" | "app" | (string & {});

export type ActionDisplay = "header" | "menu" | "footer" | (string & {});

export type ActionPortConflict = "ask" | "free" | "fail";

// "" / "header" / "button" all render in the header row. "button" is the
// legacy alias kept around for back-compat.
export const isHeaderDisplay = (d: string) =>
  d === "" || d === "header" || d === "button";
export const isFooterDisplay = (d: string) => d === "footer";

export interface ActionsLayout {
  // The header and footer rows each hold action ids and zone items
  // (@zone/<name>), in order.
  header: string[];
  footer: string[];
  // A zone's list key (the zone name, or zone/layer for a layer) → the
  // buttons inside it, in order. A zone's keys appear in layer order.
  zones: Record<string, string[]>;
}

export type ZoneRows = 1 | 2 | 3;

// The bar a zone sits in.
export type ZoneDisplay = "header" | "footer";

export interface LayerInfo {
  name: string;
  label?: string;
  position?: number;
}

// A framed spot in the header or footer row that holds buttons. Placement
// only: the buttons point at it with `display: <name>`.
export interface ZoneInfo {
  name: string;
  label: string;
  rows: ZoneRows;
  // Absent from an older host's payload, which means the header.
  display?: ZoneDisplay;
  position?: number;
  // The config file that declares the zone; edits and removal go there.
  source: "project" | "repo" | "global";
  // Sorted; absent or empty means one implicit layer.
  layers?: LayerInfo[];
  // Folded into one button; absent means expanded.
  collapsed?: boolean;
}

export const zoneDisplayOf = (zone: Pick<ZoneInfo, "display">): ZoneDisplay =>
  zone.display === "footer" ? "footer" : "header";

export interface ActionInputOption {
  label: string;
  value: string;
  // Set when label was rendered from variables or $(…); the text as written.
  configLabel?: string;
}

export interface ActionInputInfo {
  key: string;
  label: string;
  configLabel?: string;
  type: string;
  required: boolean;
  placeholder: string;
  default: string;
  persist: boolean;
  options?: ActionInputOption[];
}

// What a button knows about its popup before the card opens: the format the
// config names, the page's size, and why the config can't make one.
export interface ActionPopupInfo {
  format: string;
  title?: string;
  width: number;
  height: number;
  problem?: string;
}

// The page a click on the action opens in a tab of its own, in place of
// running a command: its format, heading and why the config can't make one.
export interface ActionAppInfo {
  format: string;
  title?: string;
  problem?: string;
}

export interface ActionInfo {
  name: string;
  // What the button shows. A label with variables or $(…) commands arrives
  // rendered, with the text as written in configLabel for edit forms.
  label: string;
  configLabel?: string;
  // `cmd` as written, when this computer runs its own command instead.
  configCmd?: string;
  // Hovering the button runs its label commands again.
  labelRefreshOnHover?: boolean;
  // The `<svg>` the button draws as an image in place of `label` (its
  // `labelSvg`, rendered); `label` stays its name and its fallback.
  labelSvg?: string;
  emoji?: string;
  // The emoji as written when variables or $(…) rendered it.
  configEmoji?: string;
  color?: string;
  shortcut?: string;
  // The repo's shortcut as written, while it waits to be allowed.
  configShortcut?: string;
  // The repo's .lpm.yml would change this action of the user's once allowed.
  repoWaits?: boolean;
  cmd: string;
  cwd?: string;
  port?: number[];
  portConflict?: ActionPortConflict;
  env?: Record<string, string>;
  confirm: boolean;
  display: ActionDisplay;
  // The layer of the zone named by display; a missing one means the first.
  layer?: string;
  primary?: string;
  // Task handed to the AI agent the command launches, submitted once the agent
  // is ready. Only meaningful for terminal actions whose cmd starts an agent CLI.
  prompt?: string;
  type?: ActionType;
  // Set for an option being edited: its button's type, which it has anyway.
  menuType?: ActionType;
  reuse?: boolean;
  position?: number;
  inputs?: ActionInputInfo[];
  popup?: ActionPopupInfo;
  app?: ActionAppInfo;
  children?: ActionInfo[];
}

// A task to run on each freshly created copy from "Bulk Duplicate": either an
// existing project action or an ad-hoc shell command typed by the user. An
// optional `prompt` is submitted into the terminal once the launched program is
// ready — mainly to seed an AI agent with a task. A plain string is a text-only
// prompt; an array is an ordered set of paste parts (text runs and image paths)
// so an attached image lands as its own bracketed paste, exactly like a manual
// composer send.
export type SpawnTask =
  // `fixedAccount`: a scheduled job's run, which never switches Claude accounts.
  // `agentOnly`: the prompt holds someone else's text, or a phone said only an
  // agent gets it (see spawnPrompt).
  // `request`: an `lpm run` waiting to hear which tab it opened (openedTab.ts).
  | {
      kind: "action";
      actionName: string;
      prompt?: string | string[];
      agentOnly?: boolean;
      launchModel?: ModelPick;
      fixedAccount?: boolean;
      request?: number;
    }
  | {
      kind: "command";
      command: string;
      cwd?: string;
      prompt?: string | string[];
      agentOnly?: boolean;
      launchModel?: ModelPick;
      request?: number;
    }
  // Continue an agent conversation in a new tab: a fork in a copy, an automation
  // run taken over, or a session handed to the same project on another
  // computer. `command` launches
  // it; startCmd/resumeCmd become the new tab's persisted restore identity.
  // `claudeSession` asks the copy to pull the source transcript into its own
  // session directory first (Claude keys transcripts by cwd; Codex doesn't).
  | {
      kind: "fork";
      command: string;
      // Sent to the agent once the fork starts; a restored tab doesn't send it.
      prompt?: string;
      label: string;
      startCmd?: string;
      resumeCmd?: string;
      actionName?: string;
      emoji?: string;
      color?: string;
      memory?: TerminalMemoryRef;
      // `at`: the entry a fork from one message ends its conversation with,
      // written as session `forkId` there.
      claudeSession?: { sourceProject: string; sessionId: string; at?: string; forkId?: string };
    };

// What a duplicated copy runs once created: nothing, a project action, or an
// ad-hoc command — the authoring side of SpawnTask in the "Bulk Duplicate" flow.
export type RunMode = "none" | "action" | "command";

export type DuplicateMode = "copy" | "worktree";

// A copy the "Bulk Duplicate" flow has promised but not yet created. The sidebar
// deals a row into `parent`'s deck for each, so the list shows where the copy is
// going to land while it is being made.
export interface PendingDuplicate {
  id: number;
  parent: string;
  // What it's going to be called, as a project and in the list
  // (store/pendingCopies.ts).
  name: string;
  label: string;
  worktree: boolean;
  // It's its turn; the ones after it wait.
  making?: boolean;
  // What starts in it once it's set up (copySetup.ts).
  starts?: string;
}

// A copy's per-run override of the shared default. `null` at the call site means
// the copy inherits the default. Its prompt is `null` while it's the shared one,
// until someone edits it for this copy.
export interface CopyOverride {
  mode: RunMode;
  actionName: string;
  command: string;
  prompt: ComposerValue | null;
}

// A copy's run-mode choice in the duplicate UI, including the "default" sentinel
// that means "inherit the shared default" rather than override it.
export type CopyRunMode = RunMode | "default";

export type WorkState = "in_progress" | "blocked" | "done" | "custom";

// A person's own reading of a project, apart from what its agent is doing
// (statusEntries). A custom status carries its label and emoji with it, so
// the row still reads after that status leaves the palette in Settings.
export interface WorkStatus {
  state: WorkState;
  label?: string;
  emoji?: string;
  note?: string;
  since: number;
}

export interface CustomWorkStatus {
  label: string;
  emoji: string;
  // Asks for a line about the copy each time it is applied, as Blocked does.
  withNote?: boolean;
}

export interface RepoConfigError {
  // The problem in words, naming its line.
  error: string;
  // The file still gives its actions; only its services and profiles are lost.
  actions: boolean;
}

export interface ProjectInfo {
  name: string;
  session: string;
  root: string;
  label?: string;
  // A few lines on what the project is for, with the links to its ticket or
  // thread. Set in Duplicate or from the row's menu (About…).
  about?: string;
  running: boolean;
  services: ServiceInfo[];
  allServices: ServiceInfo[];
  actions: ActionInfo[];
  zones?: ZoneInfo[];
  profiles: ProfileInfo[];
  activeProfile: string;
  // The profile it last started with, which Start runs again; empty when none
  // was picked yet or it's gone. Absent from a computer on an older lpm.
  lastProfile?: string;
  statusEntries: StatusEntry[];
  // Finished agents already opened, kept until archived (status/seen.rs).
  seenEntries?: StatusEntry[];
  // The terminals whose agent has something scheduled and will start on it by
  // itself, as Claude's /loop does (status/schedules.rs).
  scheduledPanes?: string[];
  // On a connected computer's project: its agents' tabs, in tab order, the
  // pinned ones without a terminal while that computer hasn't opened it
  // (peer/projectTabs.ts).
  tabs?: ProjectTab[];
  // A connected computer that isn't answering: what its agents do now isn't
  // known, whatever the two lists above hold.
  statusUnknown?: boolean;
  configError?: string;
  // Where its folder was, when it was moved or deleted outside lpm: nothing
  // starts in it until it's back.
  folderGone?: string;
  // Actions left out because they don't parse, each naming where and why.
  actionErrors?: string[];
  // Why the repo's .lpm.yml doesn't load; absent while it does.
  repoConfigError?: RepoConfigError;
  // Commands the repo's .lpm.yml would run by itself (labels, labelSvg,
  // popups, automations), held until the user allows them.
  heldCommands?: string[];
  parentName?: string;
  worktree?: boolean;
  // The branch lpm made for a worktree, when its name doesn't give it: one
  // started from an issue.
  worktreeBranch?: string;
  isRemote: boolean;
  // The SSH host a remote project is on, as its config names it. Absent from a
  // connected computer too old to say.
  sshHost?: string;
  // An archived project opened for now: listed by this window only, under
  // "From the Archive", and still archived everywhere else.
  archived?: boolean;
  workStatus?: WorkStatus;
  // The project's own Claude account pin: absent when unset, "" for the main
  // login, otherwise a ClaudeAccount id.
  claudeAccount?: string;
  // The project's own ordered account list ("default" is the main login);
  // empty on a copy that uses the main accounts instead of its parent's.
  claudeAccounts?: string[];
  // The project's own Codex account: absent when unset, "" for the main login,
  // otherwise a CodexAccount id.
  codexAccount?: string;
  // The project's own auto pull choice; absent follows its parent, then Settings.
  autoPull?: boolean;
  // How far apart each copy's ports sit, when its original gives copies their
  // own (on the original and every copy). Absent: copies share the original's.
  copyPorts?: number;
  // How far this copy's ports moved.
  portOffset?: number;
  // On a new copy whose install or setup script still runs: which command, and
  // since when (copy_setup.rs).
  setup?: { command: string; startedAt: number };
  // While a Start installs the packages lpm cleaned: which command, since when, and
  // when they were cleaned, in Unix seconds, and what that freed (start_installs.rs).
  installing?: { command: string; startedAt: number; cleaned?: { at: number; freed: number } };
}

/** An agent's tab, as the sidebar lists it. */
export interface ProjectTab {
  /** The live terminal, or null for a tab whose project isn't open. */
  id: string | null;
  /** The tab's own id across restarts. */
  key: string;
  title: string;
  /** The agent CLI the tab launches: "claude", "codex"… */
  cli: string;
  /** Its agent was quit and the tab is a plain shell now. */
  ended: boolean;
  pinned: boolean;
  /** Its agent has said what it is doing, so with no status it is idle. Absent
   *  from a computer on an older lpm. */
  reports?: boolean;
  /** The conversation its agent runs. Absent from a computer on an older lpm. */
  session?: AgentSessionRef | null;
  /** On a forked session: its number. */
  fork?: number;
}

// What a project's new Claude sessions use, as written by the project menu.
export type ClaudeAccountChoice =
  | { kind: "parent" }
  | { kind: "main" }
  | { kind: "pin"; id: string }
  | { kind: "list"; ids: string[] };

export interface TokenUsage {
  inputTokens: number;
  cachedInputTokens: number;
  cacheCreationInputTokens: number;
  cacheCreation1hInputTokens?: number;
  cacheReadInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
}

export interface UsageBreakdown {
  key: string;
  label: string;
  sessions: number;
  tokens: TokenUsage;
  provider?: string;
  fast?: boolean;
  longContext?: boolean;
}

export interface DailyModelUsage {
  provider: string;
  model: string;
  tokens: TokenUsage;
  fast?: boolean;
  longContext?: boolean;
}

// One project's usage with one agent on one day. `sessions` ran that day,
// `started` of them began on it.
export interface DailyProjectUsage {
  project: string;
  provider: string;
  sessions: number;
  started: number;
  models: DailyModelUsage[];
}

export interface DailyUsage {
  date: string;
  claudeTokens: number;
  codexTokens: number;
  totalTokens: number;
  models: DailyModelUsage[];
  // Absent from an older computer's stats.
  projects?: DailyProjectUsage[];
}

// The period of the same length just before (7 and 30 days only).
export interface PreviousUsage {
  sessions: number;
  totals: TokenUsage;
  projects: UsageBreakdown[];
}

export interface AgentSessionUsage {
  provider: string;
  project: string;
  model: string;
  startedAt: number;
  lastAt: number;
  tokens: TokenUsage;
  // What each of its models used. Absent from an older computer's stats.
  models?: DailyModelUsage[];
  // The computer that ran it ("local" or a paired one's slug), set when several
  // computers' sessions are listed together.
  machine?: string;
}

export interface UsageSource {
  provider: string;
  files: number;
}

export interface AgentUsageStats {
  generatedAt: number;
  days: number;
  sessions: number;
  totals: TokenUsage;
  providers: UsageBreakdown[];
  projects: UsageBreakdown[];
  models: UsageBreakdown[];
  daily: DailyUsage[];
  // Today's usage by the hour, each `date` ending in "T09". Only for today, and
  // absent when a computer with an older lpm is counted.
  hours?: DailyUsage[];
  recentSessions: AgentSessionUsage[];
  sources: UsageSource[];
  previous?: PreviousUsage;
  // The duplicates and worktrees among the projects, each with its original.
  copies?: Record<string, string>;
}

// A computer the Stats page can show: this one ("local") or a paired one.
export interface UsageMachine {
  id: string;
  name: string;
  platform: string;
  headless?: boolean;
  local: boolean;
  connected: boolean;
  // Its total for the period, once read.
  totalTokens?: number;
  // Why its stats couldn't be read, leaving it out of the total.
  error?: string;
}

export interface MachinesUsage {
  machine: string;
  stats: AgentUsageStats;
  machines: UsageMachine[];
}

// A user-created sidebar folder. Persisted in ~/.lpm/groups.json; `members` are
// project names in their within-folder order — usually top-level projects, but
// a duplicate explicitly placed in a folder is listed here too (promoted out of
// its parent's nesting).
export interface ProjectGroup {
  id: string;
  name: string;
  collapsed?: boolean;
  members: string[];
}

// A project is a duplicate (renders as a child of its parent) when its parent
// is also present in the list. `present.has` is satisfied by a Set of names or
// a Map keyed by name. This is the single rule for "is this a top-level project"
// — the names eligible for sidebar order/folder membership are the non-duplicates.
export function isDuplicate(
  project: ProjectInfo,
  present: { has(name: string): boolean },
): boolean {
  return !!(project.parentName && present.has(project.parentName));
}

export const STATUS_RUNNING = "Running";
export const STATUS_DONE = "Done";
export const STATUS_WAITING = "Waiting";
export const STATUS_ERROR = "Error";

export const GIT_CHANGED_EVENT = "git-changed";
// An agent's turn was saved as over: { path: projectRoot }.
export const AGENT_TURN_SAVED_EVENT = "agent-turn-saved";

export type PullRequestState = "OPEN" | "MERGED" | "CLOSED";

export type PrCheckState = "pass" | "fail" | "pending" | "skipped";

export interface PrCheck {
  name: string;
  workflow: string;
  state: PrCheckState;
  url: string;
  // The earlier push this result is from, when the branch's newest push didn't
  // run the check. Never set on a pull request's checks.
  commit?: string;
  // RFC 3339; neither while it waits for a runner.
  startedAt?: string;
  completedAt?: string;
}

// How long a check of this name usually takes to pass.
export interface UsualCheckTime {
  workflow: string;
  name: string;
  seconds: number;
}

// Why a check failed: the step that failed and the last lines it printed;
// `more` when the step printed more than that.
export interface CheckFailedLog {
  step: string;
  lines: string[];
  more: boolean;
}

// A review comment still open on a pull request, with its replies, oldest
// first. `id` is what a reply or resolve names it by.
export interface ReviewThread {
  id: string;
  path: string;
  line: number | null;
  outdated: boolean;
  url: string;
  comments: { author: string; body: string; createdAt: string }[];
}

// The open review comments and what an agent is told to address them (empty
// when there are none).
export interface ReviewThreads {
  threads: ReviewThread[];
  prompt: string;
}

// Services another dev tool's file in the project folder lists (Solo's
// solo.yml, Claude's .claude/launch.json, Paradev's .paradev/config.json) that
// the project doesn't run yet, offered before anything is added.
export interface RepoSetup {
  file: string;
  tool: string;
  services: { name: string; cmd: string; cwd: string; port: number | null; env: Record<string, string> }[];
}

// One thing a project is missing before its services can run. `action` is what
// the button that sorts it out says, null when lpm can't; `command` what that
// button runs in a terminal. `started`: it was run and hasn't done its work yet.
export interface StartItem {
  id: string;
  kind: "packages" | "env" | "tool" | "database";
  title: string;
  detail: string;
  action: string | null;
  command: string | null;
  started: boolean;
}

// What sorting one out leaves to do here: a command to run in a terminal, or a
// file to open. Both paths are in the project.
export interface StartFix {
  command: string | null;
  cwd: string | null;
  open: string | null;
}

// The checks on the commit a branch with no open pull request last pushed.
export interface CommitChecksInfo {
  sha: string;
  title: string;
  url: string;
  checks: PrCheck[];
  // What a Fix with … agent is told while something fails.
  fixPrompt?: string;
}

// How one pushed commit did on CI by itself.
export interface CommitCi {
  sha: string;
  state: "fail" | "pending" | "pass";
}

export interface PullRequestInfo {
  number: number;
  url: string;
  state: PullRequestState;
  title: string;
  isDraft: boolean;
  // A merged PR holding every commit in this checkout. Absent on a PR known
  // only from creating it, and from a paired computer that predates it.
  headMerged?: boolean;
  // Absent on a PR known only from creating it, before the first lookup.
  checks?: PrCheck[];
  // What a Fix with … agent is told while an open PR's checks fail.
  fixPrompt?: string;
  // "gitlab" for a GitLab merge request (gitlab_mr.rs); absent on GitHub.
  host?: "gitlab";
  // Where an open one's review stands; absent when nobody was asked.
  review?: PrReview;
}

// GitHub's review decision, or what the latest reviews add up to on a
// repository that doesn't require them (pull_request_approval.rs). GitLab
// names nobody.
export interface PrReview {
  state: "approved" | "changes" | "waiting";
  approvedBy: string[];
  changesBy: string[];
  waitingOn: string[];
}

export type PrMergeMethod = "merge" | "squash" | "rebase";

// How GitHub stands on merging an open pull request, in its own words, with
// the methods the repository allows (pull_request_merge.rs; the phone gets the
// same object).
export interface PrMergeOffer {
  mergeable: string;
  state: string;
  review: string;
  head: string;
  base?: string;
  methods: PrMergeMethod[];
  // GitHub deletes the branch by itself once it's merged.
  deletesBranch: boolean;
  // Whoever `gh` is signed in as may bypass the rules holding it back.
  canBypass?: boolean;
}

export const PR_MERGE_WATCH_EVENT = "pr-merge-watch";

// A pull request lpm merges once its checks pass (pr_merge_watch.rs).
export interface PrMergeWatch {
  path: string;
  number: number;
  title: string;
  method: PrMergeMethod;
  deleteBranch: boolean;
  // Merges past the base branch's rules if they still hold it back by then.
  bypass: boolean;
  // Leaves a commit no check ran on to the person.
  needsChecks?: boolean;
  state: "waiting" | "merged" | "stopped" | "cancelled";
  reason?: string;
  deletedBranch: boolean;
  // The branch it merges into. Absent until read, and from an older paired computer.
  base?: string;
  // Stopped by a failed check: what a Fix with … agent is told.
  fixPrompt?: string;
}

export const CI_FIX_LOOP_EVENT = "ci-fix-loop";

// Keep fixing until green on a project (ci_fix_loop.rs): the agent a Fix with …
// opened gets each new failure until the checks pass, for up to `maxRounds`.
export interface CiFixLoop {
  project: string;
  agent: string;
  branch: string;
  // 0 while nothing has failed yet: a loop armed as its pull request opened.
  round: number;
  maxRounds: number;
  state: "starting" | "fixing" | "watching" | "passed" | "stopped" | "cancelled";
  sha: string;
  // Where it stands, in one line: "Claude Code pushed 7c41e2a · watching the new run".
  detail: string;
  reason?: string;
  progress: number;
  // Passed, with the merge of this pull request waiting on it, which says how
  // it all went.
  merges?: number;
}

export interface PullRequestMergeInfo extends PullRequestInfo {
  merge: PrMergeOffer;
  // What a Resolve with … agent is told while it conflicts with its base.
  resolvePrompt?: string;
}

export const MEMORY_CHANGED_EVENT = "memory-changed";

export interface MemorySession {
  name: string;
  title: string;
  path: string;
  updatedAt: number;
  size: number;
  content: string;
}

export interface MemoryState {
  exists: boolean;
  dir: string;
  sessions: MemorySession[];
}

export type AICLI = "claude" | "codex" | "gemini" | "opencode";

export function isAICLI(v: unknown): v is AICLI {
  return v === "claude" || v === "codex" || v === "gemini" || v === "opencode";
}

export interface AIModelOption {
  value: string;
  label: string;
}

export interface AIEffortOption {
  value: string;
  label: string;
}

export interface AICLIOption {
  value: AICLI;
  label: string;
  models?: AIModelOption[];
  efforts?: AIEffortOption[];
}

// Claude Code's --effort flag accepts low/medium/high/xhigh/max
// (verified via `claude --help`). "" means omit the flag and use the
// CLI default.
const CLAUDE_EFFORTS: AIEffortOption[] = [
  { value: "", label: "Default" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra High" },
  { value: "max", label: "Max" },
];

// Codex's `-c model_reasoning_effort=...` config accepts low/medium/high/xhigh
// on every model; `max` and `ultra` ride on top for the models that list them
// (see CODEX_TOP_EFFORTS). `minimal` exists in the codex CLI source but is
// rejected by current GPT-5.x models — kept out to avoid surfacing an option
// that errors at run time.
const CODEX_EFFORTS: AIEffortOption[] = [
  { value: "", label: "Default" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra High" },
];

export const AI_CLI_OPTIONS: AICLIOption[] = [
  {
    value: "claude",
    label: "Claude Code",
    models: [
      { value: "", label: "Default" },
      { value: "fable", label: "Fable" },
      { value: "opus", label: "Opus" },
      { value: "sonnet", label: "Sonnet" },
      { value: "haiku", label: "Haiku" },
    ],
    efforts: CLAUDE_EFFORTS,
  },
  {
    value: "codex",
    label: "Codex",
    models: [
      { value: "", label: "Default" },
      { value: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
      { value: "gpt-6.2-astra", label: "GPT-6.2 Astra" },
      { value: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
      { value: "gpt-6.1-sol", label: "GPT-6.1 Sol" },
      { value: "gpt-6-astra", label: "GPT-6 Astra" },
      { value: "gpt-6-sol", label: "GPT-6 Sol" },
      { value: "gpt-6-luna", label: "GPT-6 Luna" },
      { value: "gpt-5.6-sol", label: "GPT-5.6 Sol" },
      { value: "gpt-5.6-terra", label: "GPT-5.6 Terra" },
      { value: "gpt-5.6-luna", label: "GPT-5.6 Luna" },
      { value: "gpt-5.5", label: "GPT-5.5" },
      { value: "gpt-5.4", label: "GPT-5.4" },
      { value: "gpt-5.4-mini", label: "GPT-5.4 Mini" },
      { value: "gpt-5.4-nano", label: "GPT-5.4 Nano" },
      { value: "gpt-5.3-codex", label: "GPT-5.3 Codex" },
    ],
    efforts: CODEX_EFFORTS,
  },
  { value: "gemini", label: "Gemini" },
  { value: "opencode", label: "OpenCode" },
];

function liveCLI(cli: AICLI): cli is "claude" | "codex" {
  return cli === "claude" || cli === "codex";
}

// The models to offer for `cli` on `machine`: what the CLI there lists, once
// lpm has read it, else the list above. "Default" leads either way.
export function aiModels(cli: AICLI, machine = LOCAL_MACHINE): AIModelOption[] {
  const shipped = AI_CLI_OPTIONS.find((o) => o.value === cli)?.models ?? [];
  const live = liveCLI(cli) ? catalogModels(cli, machine) : null;
  if (!live) return shipped;
  return [
    { value: "", label: "Default" },
    ...live.filter((m) => !m.hidden).map(({ value, label }) => ({ value, label })),
  ];
}

// A model a pick may keep: one any computer's CLI knows, hidden ones included,
// or one this build shipped with — a saved pick isn't dropped for being
// missing from a list that was read before the CLI caught up.
export function aiKnowsModel(cli: AICLI, model: string): boolean {
  if (!model) return true;
  if (liveCLI(cli) && catalogModel(cli, model)) return true;
  return AI_CLI_OPTIONS.find((o) => o.value === cli)?.models?.some((m) => m.value === model) ?? false;
}

export function aiModelLabel(cli: AICLI, model: string): string {
  const live = liveCLI(cli) ? catalogModel(cli, model) : null;
  return (
    live?.label ??
    AI_CLI_OPTIONS.find((o) => o.value === cli)?.models?.find((m) => m.value === model)?.label ??
    model
  );
}

export function aiPickLabel(cli: AICLI, model: string): string {
  const base = AI_CLI_OPTIONS.find((o) => o.value === cli)?.label ?? cli;
  return model ? `${base} ${aiModelLabel(cli, model)}` : base;
}

export function aiDefaultModel(cli: AICLI): string {
  return AI_CLI_OPTIONS.find((o) => o.value === cli)?.models?.[0]?.value ?? "";
}

// The two Codex effort levels above xhigh, each with the models that take it.
// Sending one to a model without it is a hard 400 from the API mid-run, so an
// unpinned model ("Default", i.e. whatever the codex CLI is configured with)
// stays on the levels every model shares.
const CODEX_TOP_EFFORTS: { option: AIEffortOption; models: ReadonlySet<string> }[] = [
  {
    option: { value: "max", label: "Max" },
    models: new Set([
      "gpt-6.2-sol",
      "gpt-6.2-astra",
      "gpt-6.1-terra",
      "gpt-6.1-sol",
      "gpt-6-astra",
      "gpt-6-sol",
      "gpt-6-luna",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
    ]),
  },
  {
    option: { value: "ultra", label: "Ultra" },
    models: new Set([
      "gpt-6.2-sol",
      "gpt-6.2-astra",
      "gpt-6.1-terra",
      "gpt-6.1-sol",
      "gpt-6-astra",
      "gpt-6-sol",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
    ]),
  },
];

// Effort options for a CLI/model pair. Only Codex varies by model — Claude
// takes every level on every model — and Codex lists each model's own levels.
export function aiEfforts(cli: AICLI, model: string): AIEffortOption[] {
  const base = AI_CLI_OPTIONS.find((o) => o.value === cli)?.efforts ?? [];
  if (cli !== "codex") return base;
  const live = catalogModel("codex", model)?.efforts;
  if (live) return [base[0], ...live.map(effortOption)];
  return [
    ...base,
    ...CODEX_TOP_EFFORTS.filter((t) => t.models.has(model)).map((t) => t.option),
  ];
}

// effectiveEffort drops an effort the current CLI/model wouldn't accept back to
// the model's default, so call sites can pass a saved pick straight into the
// backend binding instead of failing the run on a stale level.
export function aiEffectiveEffort(cli: AICLI, model: string, effort: string): string {
  return aiEfforts(cli, model).some((e) => e.value === effort) ? effort : "";
}

// Codex Fast Mode (`service_tier=fast`) eligibility is listed centrally so
// the picker and the call-site guard agree.
const CODEX_FAST_MODELS: ReadonlySet<string> = new Set([
  "gpt-6.2-sol",
  "gpt-6.2-astra",
  "gpt-6.1-terra",
  "gpt-6.1-sol",
  "gpt-6-astra",
  "gpt-6-sol",
  "gpt-6-luna",
  "gpt-5.6-sol",
  "gpt-5.6-terra",
  "gpt-5.6-luna",
  "gpt-5.5",
  "gpt-5.4",
]);

export function aiSupportsFast(cli: AICLI, model: string): boolean {
  if (cli !== "codex") return false;
  const live = catalogModel("codex", model);
  return live ? !!live.fast : CODEX_FAST_MODELS.has(model);
}

// effectiveFast collapses the saved toggle to false whenever the current
// CLI/model wouldn't accept it, so call sites can pass the result straight
// into the backend binding without re-checking eligibility.
export function aiEffectiveFast(
  cli: AICLI,
  model: string,
  fast: boolean,
): boolean {
  return fast && aiSupportsFast(cli, model);
}

export function resolveAIPick(
  savedCli: string | undefined,
  savedModel: string | undefined,
  aiCLIs: Record<string, boolean>,
): { cli: AICLI; model: string } | null {
  if (savedCli && aiCLIs[savedCli]) {
    const opt = AI_CLI_OPTIONS.find((o) => o.value === savedCli);
    if (opt) {
      const m = savedModel ?? "";
      const valid = opt.models ? aiKnowsModel(opt.value, m) : m === "";
      return { cli: opt.value, model: valid ? m : aiDefaultModel(opt.value) };
    }
  }
  const fallback = AI_CLI_OPTIONS.find((o) => aiCLIs[o.value]);
  if (!fallback) return null;
  return { cli: fallback.value, model: aiDefaultModel(fallback.value) };
}

export interface StatusEntry {
  key: string;
  value: string;
  icon?: string;
  color?: string;
  priority: number;
  // When this state began.
  timestamp: number;
  paneID?: string;
  // What the tab it ran in was called, on a connected computer's agent that lost
  // its terminal.
  tab?: string;
  // When the agent picked the turn up, carried across the states within it —
  // absent when the turn's start was never seen. See status.rs.
  turnStart?: number;
  // When the turn finished; absent while it is still running.
  endedAt?: number;
  // When the user opened this finished agent; only on `seenEntries`.
  seenAt?: number;
  // On a Running whose turn stopped beside background shells and only waits for
  // them: when it stopped, and what each shell is doing. See donehold.rs.
  pausedAt?: number;
  shells?: string[];
}

export type GeneratorIcon =
  | { type: "brand"; value: string }
  | { type: "emoji"; value: string }
  | { type: "image"; value: string };

export type GeneratorType = "ai" | "command";

export interface Generator {
  id: string;
  label: string;
  icon: GeneratorIcon;
  type: GeneratorType;
  prompt: string;
  cli?: AICLI;
  command?: string;
  builtin?: boolean;
}

export type GeneratorDraft = Omit<Generator, "id" | "builtin">;

export type GeneratorOverride = Partial<GeneratorDraft>;

// What a generator run hands to the new project's terminal. "ai" launches the
// selected agent CLI with the prompt as a launch arg; "command" runs the raw
// shell command. The AICLI is optional so the run can fall back to the global
// default when a generator predates per-generator selection.
export type GeneratorRunSpec =
  | { type: "ai"; cli?: AICLI; prompt: string }
  | { type: "command"; command: string };

export interface GeneratorsConfig {
  order: string[];
  hiddenDefaults: string[];
  overrides: Record<string, GeneratorOverride>;
  custom: Generator[];
  promptActions?: ComposerAction[];
}

// A named Claude login. Projects reference the id (claudeAccount in their
// YAML); terminals of a pinned project run against that account instead of
// the main Claude login.
export interface ClaudeAccount {
  id: string;
  label: string;
}

// The same for Codex, referenced by a project's codexAccount.
export type CodexAccount = ClaudeAccount;
