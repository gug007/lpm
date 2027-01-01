import type { ProjectInfo, StatusEntry } from "../types";
import { parsePeerMarker, prefixName, prefixRoot, stripMarker } from "./markers";
import { MACHINE } from "../machineWords";

// Commands that must always run against the LOCAL lpm even when an argument
// looks marked: window/dock/mirror control, settings, tts, updater, account,
// vault, and the peer/remote transport commands themselves (their args, e.g.
// peer_term_attach's prefixed id, intentionally carry markers we must not
// strip). Everything else is project-scoped and safe to forward.
const LOCAL_ONLY_EXACT = new Set<string>([
  // The terminals this Mac's host kept are taken back by this Mac's windows; a
  // paired Mac's windows take back its own.
  "adopt_terminal",
  "show_terminal",
  "unclaimed_terminals",
  "talk_plan",
  // A Talk take's projects, a paired computer's among them, only name what to listen for.
  "voice_to_text_start",
  "focus_detached_window",
  "focus_main_window",
  "restore_detached_windows",
  "save_window_size",
  "load_settings",
  "save_settings",
  "start_tts",
  "stop_tts",
  "pause_tts",
  "resume_tts",
  "check_for_update",
  "install_update",
  "rollback_update",
  "cancel_update",
  "scheduled_update",
  "schedule_update",
  "cancel_scheduled_update",
  "take_update_note",
  "update_impact",
  "release_notes",
  "services_build",
  "restart_services",
  "load_claude_accounts",
  "save_claude_accounts",
  "remove_claude_account",
  "claude_account_conversations",
  "claude_accounts_status",
  "claude_account_usage",
  "claude_pool_state",
  "set_claude_pool",
  "accept_claude_pool_pick",
  "resume_claude_pool",
  "codex_accounts",
  "save_codex_accounts",
  "remove_codex_account",
  "vault_export_key",
  "vault_import_key",
  "vault_pick_backup",
  "vault_backed_up_at",
  "get_platform",
  "get_version",
  // A window opens on the Mac the person is at, a paired machine's project's too.
  "detach_project",
  "attach_project",
  // Terminal control ownership is contended LOCALLY between this Mac's windows
  // over the mirrored terminal, even for a peer-prefixed id; the host denies
  // these and resolves its own ownership from the peer's sub/claim instead.
  "terminal_claim_control",
  "terminal_present_control",
  "terminal_unpresent_control",
  "terminal_control_owner",
  // This window answering its own lpm.
  "answer_tab_request",
  // "Bring changes" always runs on the Mac that RECEIVES the work, and names the
  // source Mac in its arguments. Forwarding it would make the sender bring its
  // own changes to itself; the Rust side accepts marked or bare identifiers.
  "bring_changes_targets",
  "bring_changes_start",
  "bring_changes_cancel",
  // Continuing a session on another computer is driven from the one the
  // person is at: it names the other computer in its arguments.
  "handoff_send",
  "handoff_take",
  // The send-later list and its clock live on this Mac even when a prompt is for
  // a peer's terminal: this Mac types it in when it comes due.
  "send_later_list",
  "send_later_add",
  "send_later_reschedule",
  "send_later_send_now",
  "send_later_remove",
  "send_later_pause_queue",
  "send_later_resume_queue",
  "send_later_reorder_queue",
  "send_later_edit",
  "send_later_save",
  // So do the actions waiting to run after something: this Mac watches for it
  // and runs the action, a paired machine's project's too.
  "run_after_list",
  "run_after_arm",
  "run_after_update",
  "run_after_take",
  "notify_unattended",
  // An app opens where the person is. These take a paired machine's path and
  // handle it here: Remote-SSH, or a read-only copy fetched over the peer.
  "open_in",
  "open_file_in_editor",
  "open_path_in_default_app",
  "reveal_in_finder",
  // Saves on the computer the person is at, so the dialog and the bytes are here.
  "download_project_file",
  "cancel_file_download",
  // Reads a paired machine's file from here, a chunk at a time, so its size
  // isn't held to one frame of the peer connection.
  "notes_read_file_as_input",
  // The computers an agent here can reach are this Mac's own paired ones.
  "agent_mention_computers",
  // A popup's page is drawn on the Mac the person is at, whichever Mac made it.
  "popup_view_open",
  "popup_view_place",
  "popup_view_push",
  "popup_view_reply",
  "popup_view_close",
  "framed_page_errors",
]);

// Opening a tab on a phone goes to the computer the tab runs on, whose own phones
// can open it: `project` names that computer.
const ROUTED_REMOTE = new Set<string>(["remote_tab_phones", "remote_open_on_phone"]);

export function isLocalOnlyCommand(cmd: string): boolean {
  if (ROUTED_REMOTE.has(cmd)) return false;
  return (
    cmd.startsWith("peer_") ||
    cmd.startsWith("remote_") ||
    cmd.startsWith("tailnet_") ||
    // What was typed is kept on the Mac it was typed on, a peer terminal's too.
    cmd.startsWith("message_history_") ||
    // Syncing files with a paired computer runs here and reaches that computer
    // itself; the project and the other side's folder are separate arguments.
    cmd.startsWith("ignored_sync_") ||
    // To-dos stay on the computer they were written on, a paired one's projects' too.
    /^todos?_/.test(cmd) ||
    LOCAL_ONLY_EXACT.has(cmd)
  );
}

// A paired server keeps no logins (it has no screen to approve a sign-in on):
// the Mac keeps them under the project's name here and sends one over when its
// agent asks (signin/relay.rs). So a server project's sign-in page and logins
// are answered here. A paired Mac's projects keep theirs on that Mac.
export const SERVER_LOGIN_COMMANDS = new Set<string>([
  "sites_page",
  // Tells the server as well, whose browser it is (logins/afar.rs).
  "site_remove",
  "site_ask_again",
  "login_vault_items",
  "login_vault_item",
  "login_add",
  "login_edit",
  "login_remove",
  "chrome_import_pick",
  "chrome_import_save",
]);

// Commands whose result is a freshly created host terminal id that must be
// prefixed and then subscribed to.
export const START_TERMINAL_CMDS = new Set<string>([
  "start_terminal",
  "start_terminal_with_cwd_env",
  "start_terminal_for_restore",
  "start_terminal_for_config",
  "start_claude_login",
  "start_codex_login",
]);

// Global events forwarded from a host and re-emitted locally. Their payloads
// carry host identifiers that the shim translates before invoking callbacks.
export const GLOBAL_PEER_EVENTS = new Set<string>([
  "projects-changed",
  "status-changed",
  "git-changed",
  "agent-turn-saved",
  // A pull request armed to merge once its checks pass: { path: projectRoot, … }.
  "pr-merge-watch",
  // Keep fixing until green on a host project: { project: hostProjectName, … }.
  "ci-fix-loop",
  "ports-changed",
  "port-auto-forwarded",
  "port-forward-failed",
  "action-output",
  "action-done",
  "action-bg-output",
  "templates-changed",
  "clone-done",
  // How far a clone started on the host has got, by the id this Mac gave it.
  "clone-progress",
  "duplicate-done",
  // A copy deleted on the host left something behind: { name, message }.
  "copy-cleanup-failed",
  // The setup of a copy on the host printed more than was read: { name }.
  "copy-setup-output",
  // One of several projects deleted on the host stayed: { name, message }.
  "project-removal-failed",
  // A project deleted on the host: { name, original }.
  "project-removed",
  // A copy made on the host couldn't pull the newest commits: { project, message }.
  "copy-pull-failed",
  "agent-session",
  "agent-session-ended",
  // A Claude session's model or level news: { sessionId }, a globally unique id.
  "claude-live-model",
  "terminal-command",
  "terminals-changed",
  "job-status",
  "job-seen",
  // An automation's result there couldn't be sent: { project, jobId, … }.
  "send-to-failed",
  "memory-changed",
  // Which of the host's computers share a project's heavy work, or what they run.
  "work-sharing-changed",
  // One of those runs printed more than was read of it: { project, id }.
  "work-output",
  // Something lpm generated on the host, for the Gallery.
  "gallery-changed",
  // The videos being made on the host moved on, for the sidebar and the Gallery.
  "videos-making-changed",
  // A command saved on the host, so a Mac showing its project lists it again.
  "lpm-commands-changed",
  // An MCP server changed on the host, so a Mac showing its servers reads them again.
  "mcp-servers-changed",
  // A skill folder closed on the host, so a Mac showing its project closes it too.
  "skill-folds-changed",
  // A coding agent's progress on a generation run on the host.
  "commit-msg-progress",
  "pr-title-progress",
  "pr-description-progress",
  "branch-name-progress",
  "merge-conflict-progress",
  "action-yaml-progress",
  "composer-transform-progress",
  "statusline-gen-progress",
  "ai-generate-output",
  "skill-gen-progress",
  // A service pane's output, pushed only to the Mac whose window watches that
  // project's logs (peerlogwatch.rs): { project, pane, content }.
  "log-update",
]);

// Scan a command's arguments (top level + one array level deep) for peer
// markers. Returns the single agreed slug, null when unmarked, or throws when
// two arguments disagree — a call can only target one peer.
export function findAgreedSlug(args: unknown): string | null {
  let slug: string | null = null;
  const consider = (value: unknown) => {
    const marker = parsePeerMarker(value);
    if (!marker) return;
    if (slug === null) slug = marker.slug;
    else if (slug !== marker.slug) {
      throw new Error(`peer command targets more than one ${MACHINE.noun}`);
    }
  };
  if (args && typeof args === "object") {
    for (const value of Object.values(args as Record<string, unknown>)) {
      if (Array.isArray(value)) value.forEach(consider);
      else consider(value);
    }
  }
  return slug;
}

// Deep-ish clone of args with every marked value (top level + one array level
// deep) replaced by its host-native identifier. Non-marked values pass through.
export function stripArgs(args: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!args || typeof args !== "object") return out;
  for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
    if (typeof value === "string") out[key] = stripMarker(value);
    else if (Array.isArray(value)) {
      out[key] = value.map((v) => (typeof v === "string" ? stripMarker(v) : v));
    } else out[key] = value;
  }
  return out;
}

function translateProject(slug: string, p: ProjectInfo): ProjectInfo {
  return {
    ...p,
    name: prefixName(slug, p.name),
    // The prefixed name is a routing key, not something to read — keep the
    // human name in the label so headers and the sidebar stay clean.
    label: p.label || p.name,
    parentName: p.parentName ? prefixName(slug, p.parentName) : p.parentName,
    root: prefixRoot(slug, p.root),
    // A status entry names the pty it belongs to by the HOST's own id, while
    // every terminal here is peer-marked — so an untranslated paneID matches no
    // tab and the badge never appears. The sidebar lights anyway (it reads only
    // the value), which is exactly why this looked like a tab-only bug.
    statusEntries: prefixPanes(slug, p.statusEntries),
    seenEntries: prefixPanes(slug, p.seenEntries),
    ...(p.scheduledPanes && { scheduledPanes: p.scheduledPanes.map((id) => prefixName(slug, id)) }),
    ...(p.tabs && { tabs: p.tabs.map((t) => (t.id ? { ...t, id: prefixName(slug, t.id) } : t)) }),
  };
}

function prefixPanes(slug: string, entries: StatusEntry[] | undefined): StatusEntry[] {
  return (entries ?? []).map((e) => (e.paneID ? { ...e, paneID: prefixName(slug, e.paneID) } : e));
}

// The project names `entry` holds under `keys`, marked as the host's.
function markKeys(slug: string, keys: string[], entry: unknown): unknown {
  if (!entry || typeof entry !== "object") return entry;
  const marked = { ...(entry as Record<string, unknown>) };
  for (const key of keys) {
    const name = marked[key];
    if (typeof name === "string") marked[key] = prefixName(slug, name);
  }
  return marked;
}

// A host's job row: stamped with the machine it lives on, its projects marked.
// A standalone row keeps its empty targets; `host` is what routes it.
function translateJob(slug: string, row: unknown): unknown {
  if (!row || typeof row !== "object") return row;
  const job = row as {
    project?: unknown;
    targets?: unknown;
    archivedTargets?: unknown;
    runningIn?: unknown;
    takeOverIn?: unknown;
    ask?: unknown;
    asks?: unknown;
    liveRuns?: unknown;
    holds?: unknown;
    unreadIn?: unknown;
    memory?: { saved?: unknown };
  };
  const onHost = (ask: unknown) => {
    const a = ask as { project?: unknown } | null;
    return a && typeof a.project === "string" ? { ...a, project: prefixName(slug, a.project) } : ask;
  };
  const mark = (names: unknown[]) => names.map((n) => (typeof n === "string" ? prefixName(slug, n) : n));
  return {
    ...job,
    host: slug,
    ...(typeof job.runningIn === "string" ? { runningIn: prefixName(slug, job.runningIn) } : {}),
    ...(typeof job.takeOverIn === "string" ? { takeOverIn: prefixName(slug, job.takeOverIn) } : {}),
    ...(job.ask ? { ask: onHost(job.ask) } : {}),
    ...(Array.isArray(job.asks) ? { asks: job.asks.map(onHost) } : {}),
    ...(Array.isArray(job.memory?.saved)
      ? { memory: { ...job.memory, saved: job.memory.saved.map((at) => markKeys(slug, ["project"], at)) } }
      : {}),
    ...(Array.isArray(job.liveRuns)
      ? { liveRuns: job.liveRuns.map((entry) => markKeys(slug, ["project", "runningIn", "takeOverIn"], entry)) }
      : {}),
    ...(Array.isArray(job.holds) ? { holds: job.holds.map((entry) => markKeys(slug, ["project", "copy"], entry)) } : {}),
    ...(Array.isArray(job.unreadIn) ? { unreadIn: job.unreadIn.map((entry) => markKeys(slug, ["project"], entry)) } : {}),
    ...(typeof job.project === "string" ? { project: prefixName(slug, job.project) } : {}),
    ...(Array.isArray(job.targets) ? { targets: mark(job.targets) } : {}),
    ...(Array.isArray(job.archivedTargets) ? { archivedTargets: mark(job.archivedTargets) } : {}),
  };
}

function markPath(slug: string, entry: unknown): unknown {
  const path = entry && typeof entry === "object" ? (entry as { path?: unknown }).path : undefined;
  return typeof path === "string" && path ? { ...(entry as object), path: prefixRoot(slug, path) } : entry;
}

// The files stream from the host, and the project opens by the name that
// routes back there.
function translateGalleryItem(slug: string, entry: unknown): unknown {
  if (!entry || typeof entry !== "object") return entry;
  const item = entry as Record<string, unknown>;
  const mark = (key: string) =>
    typeof item[key] === "string" && item[key] ? { [key]: prefixRoot(slug, item[key] as string) } : {};
  return {
    ...item,
    ...mark("path"),
    ...mark("poster"),
    ...mark("captions"),
    ...(typeof item.project === "string" && item.project ? { project: prefixName(slug, item.project) } : {}),
  };
}

// Its tab is a pty of the host's, and a video made in a folder goes by that.
function translateMakingVideo(slug: string, entry: unknown): unknown {
  if (!hasText(entry, "id", "project")) return entry;
  const video = prefixFields(entry, (name) => prefixName(slug, name), "project", "terminalId");
  const { id } = entry as { id: string };
  const files = id.startsWith("/") ? ["id", "path", "still"] : ["path", "still"];
  return prefixFields(video, (path) => prefixRoot(slug, path), ...files);
}

function markPaths(slug: string, list: unknown): unknown {
  return Array.isArray(list) ? list.map((entry) => markPath(slug, entry)) : list;
}

// Every call that makes a copy of a project and answers with its name.
const COPY_CMDS = new Set([
  "duplicate_project",
  "start_duplicate_project",
  "duplicate_worktree_project",
  "start_duplicate_worktree_project",
  "check_out_pull_request",
  "start_check_out_pull_request",
  "duplicate_onto_pull_request",
  "start_duplicate_onto_pull_request",
]);

// Every skills call that answers with both lists.
const SKILL_LIST_CMDS = new Set([
  "list_lpm_commands",
  "save_lpm_command",
  "delete_lpm_command",
  "create_lpm_command_folder",
  "rename_lpm_command_folder",
  "delete_lpm_command_folder",
  "move_other_skill",
  "convert_skill",
  "share_other_skill",
]);

// Every MCP servers call that answers with the list.
const MCP_LIST_CMDS = new Set([
  "list_mcp_servers",
  "save_mcp_server",
  "remove_mcp_server",
  "set_mcp_server_enabled",
]);

// Each server's files are the host's, which Reveal opens there.
function markMcpPaths(slug: string, list: unknown): unknown {
  if (!list || typeof list !== "object") return list;
  const l = list as { servers?: unknown };
  if (!Array.isArray(l.servers)) return list;
  return {
    ...list,
    servers: l.servers.map((row) =>
      row && typeof row === "object" ? { ...row, sources: markPaths(slug, (row as { sources?: unknown }).sources) } : row,
    ),
  };
}

// A skill's SKILL.md is named by its host path, which the viewer reads there and
// Agent setup finds it by. Skills from an older host have no path to mark.
function markSkillPaths(slug: string, lists: unknown): unknown {
  if (!lists || typeof lists !== "object") return lists;
  const mark = (list: unknown) => {
    if (!list || typeof list !== "object") return list;
    const l = list as { commands?: unknown; others?: unknown };
    return { ...list, commands: markPaths(slug, l.commands), others: markPaths(slug, l.others) };
  };
  const l = lists as { global?: unknown; project?: unknown };
  return { ...lists, global: mark(l.global), project: mark(l.project) };
}

// Rewrite host identifiers in a routed command's result into their prefixed
// client-side form. Default is passthrough; start_terminal ids are handled by
// the caller (they also trigger an attach).
export function translateResult(cmd: string, slug: string, result: unknown): unknown {
  if (cmd === "list_projects") {
    const list = (result as ProjectInfo[] | null) ?? [];
    return list.map((p) => translateProject(slug, p));
  }
  if (cmd === "get_project" && result && typeof result === "object") {
    return translateProject(slug, result as ProjectInfo);
  }
  // Saving a config can rename the project; the answer is its name now.
  if (cmd === "save_config" && typeof result === "string" && result) {
    return prefixName(slug, result);
  }
  // Notes found in the host's other projects, which open by the name here.
  if (cmd === "notes_search_others" && Array.isArray(result)) {
    return result.map((hit) => markKeys(slug, ["project"], hit));
  }
  // A path found on the host is opened by the name that routes back there.
  if (cmd === "locate_path") return markPath(slug, result);
  if (cmd === "gallery_media" && Array.isArray(result)) {
    return result.map((item) => translateGalleryItem(slug, item));
  }
  if (cmd === "videos_making" && Array.isArray(result)) {
    return result.map((video) => translateMakingVideo(slug, video));
  }
  // The memory folder is the host's, and its name is the owner's name there.
  if (cmd === "read_memory_sessions" && result && typeof result === "object") {
    const r = result as { dir?: unknown };
    if (typeof r.dir === "string" && r.dir) return { ...result, dir: prefixRoot(slug, r.dir) };
  }
  // A popup's page file is on the host, so nothing here can load from beside it.
  if ((cmd === "action_popup" || cmd === "action_app") && result && typeof result === "object") {
    const r = result as { file?: unknown };
    if (typeof r.file === "string") return { ...result, file: prefixRoot(slug, r.file) };
  }
  if ((cmd === "list_all_jobs" || cmd === "list_jobs") && Array.isArray(result)) {
    return result.map((row) => translateJob(slug, row));
  }
  // The tab carrying a run on opens here, in the host's project.
  if ((cmd === "take_over_job_run" || cmd === "continue_job_run") && result && typeof result === "object") {
    const tab = result as { project: string; task: { claudeSession: { sourceProject: string } } };
    const session = tab.task.claudeSession;
    return {
      project: prefixName(slug, tab.project),
      task: {
        ...tab.task,
        claudeSession: { ...session, sourceProject: prefixName(slug, session.sourceProject) },
      },
    };
  }
  // A run names the copy it worked in, for "Open copy", and the project its
  // conversation can go on in.
  if (cmd === "job_history" && Array.isArray(result)) {
    return result.map((entry) => markKeys(slug, ["copy", "terminalIn"], entry));
  }
  // The host's live terminals in a project, named by its own pty ids — and,
  // when asked `withTabs`, the ids of its open tabs alongside.
  if (cmd === "list_project_terminals") {
    const terminals = (list: unknown) =>
      Array.isArray(list)
        ? list.map((t) =>
            t && typeof t === "object" && typeof (t as { id?: unknown }).id === "string"
              ? { ...t, id: prefixName(slug, (t as { id: string }).id) }
              : t,
          )
        : list;
    if (Array.isArray(result)) return terminals(result);
    if (result && typeof result === "object") {
      const r = result as { terminals?: unknown; tabs?: unknown };
      return {
        ...r,
        terminals: terminals(r.terminals),
        tabs: Array.isArray(r.tabs)
          ? r.tabs.map((id) => (typeof id === "string" ? prefixName(slug, id) : id))
          : r.tabs,
      };
    }
  }
  // Agent skills and settings files are named by their host path, which the
  // Toolkit then reads, saves and opens — so those calls must reach the host.
  if (cmd === "list_agent_capabilities" && result && typeof result === "object") {
    const r = result as { items?: unknown; roots?: unknown };
    return {
      ...result,
      items: markPaths(slug, r.items),
      roots: markPaths(slug, r.roots),
    };
  }
  if (cmd === "read_agent_capability") return markPath(slug, result);
  if (SKILL_LIST_CMDS.has(cmd)) return markSkillPaths(slug, result);
  if (cmd === "import_lpm_commands" && result && typeof result === "object") {
    const r = result as { list?: unknown };
    return { ...result, list: markSkillPaths(slug, r.list) };
  }
  if (cmd === "create_agent_skill" && typeof result === "string") return prefixRoot(slug, result);
  if (MCP_LIST_CMDS.has(cmd)) return markMcpPaths(slug, result);
  // Prefix the new host project's name so the client selects / marks / spawns against the id it can actually see.
  if (COPY_CMDS.has(cmd) && typeof result === "string") {
    return prefixName(slug, result);
  }
  // Each pull request names the host project that has it checked out.
  if (cmd === "project_pull_requests" && result && typeof result === "object") {
    const { pulls } = result as { pulls?: unknown };
    if (!Array.isArray(pulls)) return result;
    return {
      ...result,
      pulls: pulls.map((pull: { checkedOutIn?: unknown }) =>
        typeof pull.checkedOutIn === "string"
          ? { ...pull, checkedOutIn: prefixName(slug, pull.checkedOutIn) }
          : pull,
      ),
    };
  }
  // A batch duplicate answers with the copies' names, a batch removal with the
  // names it couldn't remove.
  if ((cmd === "duplicate_projects" || cmd === "remove_projects") && Array.isArray(result)) {
    return result.map((n) => (typeof n === "string" ? prefixName(slug, n) : n));
  }
  // Adopting a folder answers with the name it landed under (the folder's own
  // unless that was taken); an older host answers with nothing.
  if (cmd === "create_project" && result && typeof result === "object") {
    const r = result as { name?: unknown };
    if (typeof r.name === "string") return { ...result, name: prefixName(slug, r.name) };
  }
  return result;
}

export function mergeProjectLists(
  local: ProjectInfo[],
  peerLists: ProjectInfo[][],
): ProjectInfo[] {
  const merged = [...local];
  for (const list of peerLists) merged.push(...list);
  return merged;
}

const hasText = (payload: unknown, ...keys: string[]): boolean =>
  keys.every((key) => typeof (payload as Record<string, unknown> | null)?.[key] === "string");

// `payload` with each of `keys` it holds as text prefixed.
function prefixFields(payload: unknown, prefix: (value: string) => string, ...keys: string[]): unknown {
  if (!payload || typeof payload !== "object") return payload;
  const out: Record<string, unknown> = { ...payload };
  for (const key of keys) {
    const value = out[key];
    if (typeof value === "string") out[key] = prefix(value);
  }
  return out;
}

// Translate the identifier fields inside a forwarded global-event payload so a
// client-side listener sees prefixed names/roots and reacts as if the event
// were local.
export function translatePeerEventPayload(
  name: string,
  slug: string,
  payload: unknown,
): unknown {
  const named = (value: string) => prefixName(slug, value);
  switch (name) {
    case "status-changed":
    case "ports-changed":
    case "terminals-changed":
    case "memory-changed":
    case "lpm-commands-changed":
    case "mcp-servers-changed":
    case "work-sharing-changed":
      // Payload is the bare project name.
      return typeof payload === "string" ? named(payload) : payload;
    case "git-changed":
    case "agent-turn-saved":
    case "pr-merge-watch":
      return prefixFields(payload, (path) => prefixRoot(slug, path), "path");
    case "videos-making-changed":
      // It says nothing but that; only the host's own list needs reading again.
      return { machine: slug };
    case "ci-fix-loop":
    case "log-update":
    case "work-output":
    case "copy-pull-failed":
      return prefixFields(payload, named, "project");
    case "clone-done":
    case "duplicate-done":
    case "copy-cleanup-failed":
    case "copy-setup-output":
    case "project-removal-failed":
    case "project-removed":
      // `name` so a client waiting on its remote clone or duplicate matches on
      // the id it can see.
      return prefixFields(payload, named, "name", "original");
    case "port-auto-forwarded":
    case "port-forward-failed":
    case "job-status":
    case "job-seen":
    case "send-to-failed":
      // The project ("" for a standalone job) and the copy an automation ran in,
      // as this Mac names them.
      return prefixFields(payload, named, "project", "copy");
    case "agent-session":
    case "agent-session-ended":
      // A peer tab's id is the host's pty id prefixed, so both names need the
      // marker to find the tab here.
      return hasText(payload, "project", "paneId") ? prefixFields(payload, named, "project", "paneId") : payload;
    case "terminal-command":
      // The host's pty id, which a peer tab's id prefixes.
      return prefixFields(payload, named, "id");
    default:
      // projects-changed, action-output, action-done, action-bg-output,
      // templates-changed carry no host identifier to translate.
      return payload;
  }
}
