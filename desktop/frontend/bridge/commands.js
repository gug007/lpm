// Command bindings. Each export keeps its PascalCase name (imported across the
// component files) and forwards to a snake_case Tauri command via invoke();
// camelCase arg keys map to Rust snake_case params.
//
// Maintained BY HAND. To add a command: add the #[tauri::command] fn in
// src-tauri/, list it in all_command_handlers! (generated_commands.rs), and add
// an `export function Name(...) { invoke(...) }` here with camelCase arg keys.
import { routedInvoke } from "../src/peer/route";

// Every command flows through the peer router: a call whose arguments carry a
// peer marker is forwarded to that Mac; everything else runs locally unchanged.
function invoke(cmd, args) {
  return routedInvoke(cmd, args);
}

export function AckTerminalData(id, charCount) {
  return invoke("ack_terminal_data", { id, charCount });
}
export function AgentUsageStats(days) {
  return invoke("agent_usage_stats", { days });
}
export function AgentUsageMachines(days, machine, fresh) {
  return invoke("agent_usage_machines", { days, machine, fresh });
}
export function WeeklyRecap(week, period, fresh) {
  return invoke("weekly_recap", { week, period, fresh });
}
export function PushWeeklyRecap(week, title, body) {
  return invoke("push_weekly_recap", { week, title, body });
}
export function CopyPngImage(b64Data) {
  return invoke("copy_png_image", { b64Data });
}
export function SavePngImage(b64Data, name) {
  return invoke("save_png_image", { b64Data, name });
}
export function SharePngImage(b64Data, name, anchor) {
  return invoke("share_png_image", { b64Data, name, anchor });
}
export function ClaudeReadUsage(account) {
  return invoke("claude_read_usage", { account });
}
export function AgentLimits() {
  return invoke("agent_limits");
}
export function LimitReminders() {
  return invoke("limit_reminders");
}
export function SetLimitReminder(limit, window, resetsAt, name) {
  return invoke("set_limit_reminder", { limit, window, resetsAt, name });
}
export function ClearLimitReminder(limit, window) {
  return invoke("clear_limit_reminder", { limit, window });
}
export function ClaudeLimitsAccount(project) {
  return invoke("claude_limits_account", { project });
}
export function CodexLimitsAccount(project) {
  return invoke("codex_limits_account", { project });
}
export function AgentSessionTitle(projectName, provider, sessionId) {
  return invoke("agent_session_title", { projectName, provider, sessionId });
}
export function AgentForkTitle(projectName, provider, sessionId, since) {
  return invoke("agent_fork_title", { projectName, provider, sessionId, since });
}
export function AgentAskRead(projectName, terminalId) {
  return invoke("agent_ask_read", { projectName, terminalId });
}
export function AgentAskPick(projectName, terminalId, key, ts, dialog, option, text) {
  return invoke("agent_ask_pick", { projectName, terminalId, key, ts, dialog, option, text });
}
export function AgentAskTab(projectName, terminalId, key, ts, dialog, to) {
  return invoke("agent_ask_tab", { projectName, terminalId, key, ts, dialog, to });
}
export function AgentLastAnswer(projectName, provider, sessionId) {
  return invoke("agent_last_answer", { projectName, provider, sessionId });
}
export function WriteHandoffMemory(project, provider, sessionId, toAgent, title, session, reason) {
  return invoke("write_handoff_memory", { project, provider, sessionId, toAgent, title, session, reason });
}
// A project on a paired computer only routes the call there; this lpm takes no arguments.
export function AgentModels(projectName) {
  return invoke("agent_models", projectName ? { projectName } : {});
}
export function ClaudeSessionState(projectName, sessionId) {
  return invoke("claude_session_state", { projectName, sessionId });
}
export function ClaudeSessionChoices(projectName, sessionId) {
  return invoke("claude_session_choices", { projectName, sessionId });
}
export function ClaudeSessionAccount(projectName, sessionId) {
  return invoke("claude_session_account", { projectName, sessionId });
}
export function MoveSavedClaudeSession(projectName, sessionId, account) {
  return invoke("move_saved_claude_session", { projectName, sessionId, account });
}
export function ClaudeConversationUnsaved(projectName, sessionId) {
  return invoke("claude_conversation_unsaved", { projectName, sessionId });
}
export function AgentRecentAnswers(projectName, provider, sessionId, limit) {
  return invoke("agent_recent_answers", {
    projectName,
    provider,
    sessionId,
    limit,
  });
}
export function AgentConversationPoll(watch, projectName, provider, sessionId, forkedFrom, agent, kept) {
  return invoke("agent_conversation_poll", { watch, projectName, provider, sessionId, forkedFrom, agent, kept });
}
export function AgentConversationClose(watch, projectName) {
  return invoke("agent_conversation_close", { watch, projectName });
}
export function NotePromptOrigin(projectName, terminalId, text, via, name) {
  return invoke("note_prompt_origin", { projectName, terminalId, text, via, name });
}
export function AgentConversationRewound(projectName, provider, sessionId, item) {
  return invoke("agent_conversation_rewound", { projectName, provider, sessionId, item });
}
export function AgentCheckpoints(projectName, terminalId) {
  return invoke("agent_checkpoints", { projectName, terminalId });
}
export function AgentCheckpointPlan(projectName, terminalId, checkpoint, paths, since) {
  return invoke("agent_checkpoint_plan", { projectName, terminalId, checkpoint, paths, since });
}
export function AgentCheckpointFilePlan(projectName, terminalId, checkpoint, path) {
  return invoke("agent_checkpoint_file_plan", { projectName, terminalId, checkpoint, path });
}
export function AgentCheckpointFileRestore(projectName, terminalId, checkpoint, path) {
  return invoke("agent_checkpoint_file_restore", { projectName, terminalId, checkpoint, path });
}
export function AgentCheckpointRestore(projectName, terminalId, checkpoint, whole, since) {
  return invoke("agent_checkpoint_restore", { projectName, terminalId, checkpoint, whole, since });
}
export function AgentConversationPage(projectName, provider, sessionId, before, agent, until) {
  return invoke("agent_conversation_page", { projectName, provider, sessionId, before, agent, until });
}
export function AnswerVideoRemove(projectName, provider, sessionId, id) {
  return invoke("answer_video_remove", { projectName, provider, sessionId, id });
}
export function AnswerVideoStart(projectName, provider, sessionId, item, depth, quality) {
  return invoke("answer_video_start", { projectName, provider, sessionId, item, depth, quality });
}
export function AnswerVideoRemake(projectName, provider, sessionId, id, quality) {
  return invoke("answer_video_remake", { projectName, provider, sessionId, id, quality });
}
export function AgentConversationPin(projectName, provider, sessionId, item, at, text) {
  return invoke("agent_conversation_pin", { projectName, provider, sessionId, item, at, text });
}
export function AgentConversationUnpin(projectName, provider, sessionId, item) {
  return invoke("agent_conversation_unpin", { projectName, provider, sessionId, item });
}
export function AgentConversationDetail(projectName, provider, sessionId, item, agent, whole) {
  return invoke("agent_conversation_detail", { projectName, provider, sessionId, item, agent, whole });
}
export function AgentConversationImage(projectName, provider, sessionId, item, index, agent) {
  return invoke("agent_conversation_image", { projectName, provider, sessionId, item, index, agent });
}
export function AgentConversationSearch(projectName, query, exclude) {
  return invoke("agent_conversation_search", { projectName, query, exclude });
}
export function SetCopyPorts(name, step) {
  return invoke("set_copy_ports", { name, step });
}
export function CopyScripts(name) {
  return invoke("copy_scripts", { name });
}
export function SetCopyScripts(name, setup, cleanup) {
  return invoke("set_copy_scripts", { name, setup, cleanup });
}
export function AllowCopyScripts(name, setup, cleanup) {
  return invoke("allow_copy_scripts", { name, setup, cleanup });
}
export function CopySetupOutput(name) {
  return invoke("copy_setup_output", { name });
}
export function StopCopySetup(name) {
  return invoke("stop_copy_setup", { name });
}
export function PaletteChatSearch(projects, query) {
  return invoke("palette_chat_search", { projects, query });
}
export function ListAgentSessions(projectName, limit, search) {
  return invoke("list_agent_sessions", { projectName, limit, search });
}
export function ApplyClaudeLimits(enabled) {
  return invoke("apply_claude_limits", { enabled });
}
export function GetClaudeStatuslineState() {
  return invoke("get_claude_statusline_state");
}
export function ApplyClaudeStatusline(template) {
  return invoke("apply_claude_statusline", { template });
}
export function ApplyClaudeStatuslineCustom(spec) {
  return invoke("apply_claude_statusline_custom", { spec });
}
export function ClaudeStatuslinePresetSpec(id) {
  return invoke("claude_statusline_preset_spec", { id });
}
export function PreviewClaudeStatusline(selection) {
  return invoke("preview_claude_statusline", { selection });
}
export function GenerateClaudeStatusline(cli, model, effort, fast, selection, description, genId = "") {
  return invoke("generate_claude_statusline", { cli, model, effort, fast, selection, description, genId });
}
export function GetCodexStatuslineState() {
  return invoke("get_codex_statusline_state");
}
export function ApplyCodexStatusline(items, useColors) {
  return invoke("apply_codex_statusline", { items, useColors });
}
export function ResetCodexStatusline() {
  return invoke("reset_codex_statusline");
}
export function AddPortForward(project, remotePort, localPort) {
  return invoke("add_port_forward", { project, remotePort, localPort });
}
export function AttachProject(projectName) {
  return invoke("attach_project", { projectName });
}
export function BrowseFolder(defaultDir, title) {
  return invoke("browse_folder", { defaultDir, title });
}
export function RecentFolders() {
  return invoke("recent_folders", {});
}
export function WslDistros() {
  return invoke("wsl_distros");
}
export function WslHome(distro) {
  return invoke("wsl_home", { distro });
}
export function CancelAIGenerate(genId) {
  return invoke("cancel_ai_generate", { genId });
}
export function UseAIAccount(genId, account) {
  return invoke("use_ai_account", { genId, account });
}
export function CancelActionBackground(runId) {
  return invoke("cancel_action_background", { runId });
}
export function RefreshActionLabel(projectName, actionName) {
  return invoke("refresh_action_label", { projectName, actionName });
}
export function AllowRepoCommands(projectName) {
  return invoke("allow_repo_commands", { projectName });
}
export function ActionPopup(projectName, actionName, fresh) {
  return invoke("action_popup", { projectName, actionName, fresh });
}
export function ActionApp(projectName, actionName, fresh) {
  return invoke("action_app", { projectName, actionName, fresh });
}
export function PopupViewOpen(id, html, rect, background, origin) {
  return invoke("popup_view_open", { id, html, rect, background, origin });
}
export function PopupViewPlace(id, rect) {
  return invoke("popup_view_place", { id, rect });
}
export function PopupViewPush(id, payload) {
  return invoke("popup_view_push", { id, payload });
}
export function PopupViewReply(id, reply) {
  return invoke("popup_view_reply", { id, reply });
}
export function PopupViewClose(id) {
  return invoke("popup_view_close", { id });
}
export function CheckActionPortConflict(projectName, actionName) {
  return invoke("check_action_port_conflict", { projectName, actionName });
}
export function CheckAICLIs() {
  return invoke("check_aicl_is");
}
export function ListAgentCommands(cli, cwd) {
  return invoke("list_agent_commands", { cli, cwd });
}
export function ListLpmCommands(project) {
  return invoke("list_lpm_commands", { project });
}
export function LoadSkillFolds(project) {
  return invoke("load_skill_folds", { project });
}
export function SetSkillFold(project, scope, folder, open) {
  return invoke("set_skill_fold", { project, scope, folder, open });
}
export function SaveLpmCommand(project, command, previous) {
  return invoke("save_lpm_command", { project, command, previous });
}
export function DeleteLpmCommand(project, target) {
  return invoke("delete_lpm_command", { project, target });
}
export function CreateLpmCommandFolder(project, scope, name) {
  return invoke("create_lpm_command_folder", { project, scope, name });
}
export function RenameLpmCommandFolder(project, scope, name, newName) {
  return invoke("rename_lpm_command_folder", { project, scope, name, newName });
}
export function MoveOtherSkill(project, scope, name, folder, root) {
  return invoke("move_other_skill", { project, scope, name, folder, root });
}
export function ConvertSkill(project, scope, name, toLpm) {
  return invoke("convert_skill", { project, scope, name, toLpm });
}
export function ShareOtherSkill(project, name, shared) {
  return invoke("share_other_skill", { project, name, shared });
}
export function SkillUpdates(project, force) {
  return invoke("skill_updates", { project, force });
}
export function SkillChanges(project, name) {
  return invoke("skill_changes", { project, name });
}
export function UpdateSkills(project, names) {
  return invoke("update_skills", { project, names });
}
export function DeleteLpmCommandFolder(project, scope, name) {
  return invoke("delete_lpm_command_folder", { project, scope, name });
}
export function ImportLpmCommands(project, scope) {
  return invoke("import_lpm_commands", { project, scope });
}
export function ExpandLpmCommand(project, name, args, cli) {
  return invoke("expand_lpm_command", { project, name, args, cli });
}
export function RecordSlashCommand(project, name) {
  return invoke("record_slash_command", { project, name });
}
export function ListMcpServers(project) {
  return invoke("list_mcp_servers", { project });
}
export function GetMcpServer(project, key) {
  return invoke("get_mcp_server", { project, key });
}
export function SaveMcpServer(project, server) {
  return invoke("save_mcp_server", { project, server });
}
export function RemoveMcpServer(project, key, base) {
  return invoke("remove_mcp_server", { project, key, base });
}
export function SetMcpServerEnabled(project, key, on, agent = null) {
  return invoke("set_mcp_server_enabled", { project, key, on, agent });
}
export function CheckClaudeHooks() {
  return invoke("check_claude_hooks");
}
export function CheckForUpdate() {
  return invoke("check_for_update");
}
export function CheckGHCLI() {
  return invoke("check_ghcli");
}
export function GithubStarred() {
  return invoke("github_starred");
}
export function GithubSetStar(starred) {
  return invoke("github_set_star", { starred });
}
export function CheckKokoroInstalled() {
  return invoke("check_kokoro_installed");
}
export function CheckPhononInstalled() {
  return invoke("check_phonon_installed");
}
export function CheckoutBranch(cwd, branch, remote) {
  return invoke("checkout_branch", { cwd, branch, remote });
}
export function CheckPortConflicts(name, profile) {
  return invoke("check_port_conflicts", { name, profile });
}
export function CheckPortConflictsForServices(name, services) {
  return invoke("check_port_conflicts_for_services", { name, services });
}
export function ClearPortSuggestions(project) {
  return invoke("clear_port_suggestions", { project });
}
export function ClearStatus(project, paneID, value) {
  return invoke("clear_status", { project, paneId: paneID, value });
}
export function ClearPaneStatus(project, paneID) {
  return invoke("clear_pane_status", { project, paneId: paneID });
}
export function HoldPaneStatus(project, paneID) {
  return invoke("hold_pane_status", { project, paneId: paneID });
}
export function ReleasePaneStatus(project, paneID) {
  return invoke("release_pane_status", { project, paneId: paneID });
}
export function ArchiveAgentStatus(project, keys) {
  return invoke("archive_agent_status", { project, keys });
}
export function MarkAgentStatusSeen(project, keys) {
  return invoke("mark_agent_status_seen", { project, keys });
}
export function MarkAgentStatusUnread(project, keys) {
  return invoke("mark_agent_status_unread", { project, keys });
}
export function MarkTabUnread(project, paneId, agent, session) {
  return invoke("mark_tab_unread", { project, paneId, agent, session });
}
export function FinishPausedAgent(project, keys) {
  return invoke("finish_paused_agent", { project, keys });
}
export function MovePaneStatus(project, oldPaneID, newPaneID) {
  return invoke("move_pane_status", {
    project,
    oldPaneId: oldPaneID,
    newPaneId: newPaneID,
  });
}
export function MergeTrial(cwd, branch) {
  return invoke("merge_trial", { cwd, branch });
}

export function BranchLoss(cwd, name) {
  return invoke("branch_loss", { cwd, name });
}
export function CreateBranch(cwd, name, from, issue) {
  return invoke("create_branch", { cwd, name, from, issue });
}
export function CreateProject(name, root) {
  return invoke("create_project", { name, root });
}
export function CreateProjectFromClone(name, url, branch, destParent, cloneId) {
  return invoke("create_project_from_clone", { name, url, branch, destParent, cloneId });
}
export function StartCloneProject(name, url, branch, destParent, cloneId) {
  return invoke("start_clone_project", { name, url, branch, destParent, cloneId });
}
export function CancelClone(id) {
  return invoke("cancel_clone", { id });
}
export function PrepareSupportSandbox(chatId, version, cloneId) {
  return invoke("prepare_support_sandbox", { chatId, version, cloneId });
}
export function SearchSupportReports(terms) {
  return invoke("search_support_reports", { terms });
}
export function SupportGithubStatus() {
  return invoke("support_github_status");
}
export function SupportGithubAccount() {
  return invoke("support_github_account");
}
export function SupportFix(chatId) {
  return invoke("support_fix", { chatId });
}
export function SaveSupportAttachment(name, content) {
  return invoke("save_support_attachment", { name, content });
}
export function TakeSupportScreenshot() {
  return invoke("take_support_screenshot");
}
export function PickSupportFile() {
  return invoke("pick_support_file");
}
export function SupportRecordingAvailable() {
  return invoke("support_recording_available");
}
export function StartSupportRecording(limitMs) {
  return invoke("start_support_recording", { limitMs });
}
export function SupportRecordingFrame() {
  return invoke("support_recording_frame");
}
export function StopSupportRecording() {
  return invoke("stop_support_recording");
}
export function SupportPull(chatId) {
  return invoke("support_pull", { chatId });
}
export function SupportCopySize(chatId) {
  return invoke("support_copy_size", { chatId });
}
export function DeleteSupportCopy(chatId) {
  return invoke("delete_support_copy", { chatId });
}
export function ReadLogFile(path, lines) {
  return invoke("read_log_file", { path, lines });
}
export function ReadAppLog(lines) {
  return invoke("read_app_log", { lines });
}
export function StartDuplicateProject(name, label, about, excludeUncommitted, reinstallDeps, pullLatest, folderId) {
  return invoke("start_duplicate_project", { name, label, about, excludeUncommitted, reinstallDeps, pullLatest, folderId });
}
export function StartDuplicateWorktreeProject(name, label, about, reinstallDeps, folderId, issue, from) {
  return invoke("start_duplicate_worktree_project", { name, label, about, reinstallDeps, folderId, issue, from });
}
export function StartCheckOutPullRequest(name, number, reinstallDeps) {
  return invoke("start_check_out_pull_request", { name, number, reinstallDeps });
}
export function CheckOutPullRequest(name, number, reinstallDeps) {
  return invoke("check_out_pull_request", { name, number, reinstallDeps });
}
export function DuplicateOntoPullRequest(name, number, reinstallDeps) {
  return invoke("duplicate_onto_pull_request", { name, number, reinstallDeps });
}
export function StartDuplicateOntoPullRequest(name, number, reinstallDeps) {
  return invoke("start_duplicate_onto_pull_request", { name, number, reinstallDeps });
}
export function ProjectPullRequests(project, cwd, fresh) {
  return invoke("project_pull_requests", { project, cwd, fresh });
}
export function PullRequestAbout(cwd, number) {
  return invoke("pull_request_about", { cwd, number });
}

export function PullRequestChanges(cwd, number) {
  return invoke("pull_request_changes", { cwd, number });
}
export function SubmitPullRequestReview(cwd, number, verdict, body, commit, notes) {
  return invoke("submit_pull_request_review", { cwd, number, verdict, body, commit, notes });
}
export function DuplicateStatus(name) {
  return invoke("duplicate_status", { name });
}
export function GitHostInfo(cwd) {
  return invoke("git_host_info", { cwd });
}
export function BranchPullRequest(cwd) {
  return invoke("branch_pull_request", { cwd });
}
export function BranchLinks(cwd) {
  return invoke("branch_links", { cwd });
}
export function BranchPulls(cwd) {
  return invoke("branch_pulls", { cwd });
}
export function BranchCommitChecks(cwd) {
  return invoke("branch_commit_checks", { cwd });
}

export function RecentCommitChecks(cwd) {
  return invoke("recent_commit_checks", { cwd });
}
export function UsualCheckTimes(cwd) {
  return invoke("usual_check_times", { cwd });
}
export function RerunFailedChecks(cwd, runIds) {
  return invoke("rerun_failed_checks", { cwd, runIds });
}
export function RepoSetupOffer(name) {
  return invoke("repo_setup_offer", { name });
}
export function AddRepoSetup(name) {
  return invoke("add_repo_setup", { name });
}
export function CheckStart(name, profile) {
  return invoke("check_start", { name, profile });
}
export function FixStartItem(name, profile, id) {
  return invoke("fix_start_item", { name, profile, id });
}
export function CheckFailedLog(cwd, url) {
  return invoke("check_failed_log", { cwd, url });
}
export function PullRequestThreads(cwd, number) {
  return invoke("pull_request_threads", { cwd, number });
}
export function ReplyToReviewThread(cwd, number, thread, body) {
  return invoke("reply_to_review_thread", { cwd, number, thread, body });
}
export function ResolveReviewThread(cwd, number, thread) {
  return invoke("resolve_review_thread", { cwd, number, thread });
}
export function PullRequestDiscussion(cwd) {
  return invoke("pull_request_discussion", { cwd });
}
export function OpenIssues(cwd, fresh) {
  return invoke("open_issues", { cwd, fresh });
}
export function ReadIssue(cwd, number) {
  return invoke("read_issue", { cwd, number });
}
export function IssueLabels(project, tracker) {
  return invoke("issue_labels", { project, tracker });
}
export function EnvSecretStores(projectName) {
  return invoke("env_secret_stores", { projectName });
}
export function EnvSecretStates(projectName, values, ask) {
  return invoke("env_secret_states", { projectName, values, ask });
}
export function SaveEnvSecret(projectName, reference, secret) {
  return invoke("save_env_secret", { projectName, reference, secret });
}
export function OnePasswordItems(projectName) {
  return invoke("one_password_items", { projectName });
}
export function OnePasswordFields(projectName, item, vault) {
  return invoke("one_password_fields", { projectName, item, vault });
}
export function ForgeProblem(kind, host) {
  return invoke("forge_problem", { kind, host });
}
export function LinearStatus() {
  return invoke("linear_status");
}
export function LinearConnect(key) {
  return invoke("linear_connect", { key });
}
export function LinearDisconnect() {
  return invoke("linear_disconnect");
}
export function BranchIssue(cwd) {
  return invoke("branch_issue", { cwd });
}
export function PullRequestMergeOffer(cwd) {
  return invoke("pull_request_merge_offer", { cwd });
}
export function MergePullRequest(cwd, number, method, head, deleteBranch, bypass) {
  return invoke("merge_pull_request", { cwd, number, method, head, deleteBranch, bypass });
}
export function UpdatePullRequestBranch(cwd, number) {
  return invoke("update_pull_request_branch", { cwd, number });
}
export function MergePullRequestWhenReady(cwd, number, title, method, deleteBranch, bypass, needsChecks) {
  return invoke("merge_pull_request_when_ready", { cwd, number, title, method, deleteBranch, bypass, needsChecks });
}
export function CancelPullRequestMerge(cwd) {
  return invoke("cancel_pull_request_merge", { cwd });
}
export function PullRequestMergeWatch(cwd) {
  return invoke("pull_request_merge_watch", { cwd });
}
export function StartCiFixLoop(projectName, agent, prompt) {
  return invoke("start_ci_fix_loop", { projectName, agent, prompt });
}
export function CancelCiFixLoop(projectName) {
  return invoke("cancel_ci_fix_loop", { projectName });
}
export function CiFixLoopState(projectName) {
  return invoke("ci_fix_loop_state", { projectName });
}
export function ArmCiFixLoop(projectName, agent, launch) {
  return invoke("arm_ci_fix_loop", { projectName, agent, launch });
}
export function ShipOptions(projectName) {
  return invoke("ship_options", { projectName });
}
export function CreatePullRequest(cwd, title, body, base, draft, closeIssue) {
  return invoke("create_pull_request", { cwd, title, body, base, draft, closeIssue });
}
export function CreateSSHProject(name, ssh) {
  return invoke("create_ssh_project", { name, ssh });
}
export function CreateTemplate(name) {
  return invoke("create_template", { name });
}
export function DeleteBranch(cwd, name) {
  return invoke("delete_branch", { cwd, name });
}
export function DeleteMemorySession(project, name) {
  return invoke("delete_memory_session", { project, name });
}
export function DeleteRemoteTrackingRef(cwd, remote, name) {
  return invoke("delete_remote_tracking_ref", { cwd, remote, name });
}
export function DeleteTemplate(name) {
  return invoke("delete_template", { name });
}
export function TemplateUse(name) {
  return invoke("template_use", { name });
}
export function SetTemplateUse(name, project, on) {
  return invoke("set_template_use", { name, project, on });
}
export function DetachProject(projectName) {
  return invoke("detach_project", { projectName });
}
export function DetectServicePorts(name) {
  return invoke("detect_service_ports", { name });
}
export function ListPortsOverview(computers) {
  return invoke("list_ports_overview", { computers });
}
export function KillPortHolder(machine, pid, port) {
  return invoke("kill_port_holder", { machine, pid, port });
}
export function DismissPortSuggestion(project, port) {
  return invoke("dismiss_port_suggestion", { project, port });
}
export function DuplicateProject(name, label, about, excludeUncommitted, reinstallDeps, pullLatest, folderId) {
  return invoke("duplicate_project", { name, label, about, excludeUncommitted, reinstallDeps, pullLatest, folderId });
}
export function DuplicateWorktreeProject(name, label, about, reinstallDeps, folderId, issue, from) {
  return invoke("duplicate_worktree_project", { name, label, about, reinstallDeps, folderId, issue, from });
}
export function DuplicateProjects(name, count, excludeUncommitted, reinstallDeps, pullLatest) {
  return invoke("duplicate_projects", { name, count, excludeUncommitted, reinstallDeps, pullLatest });
}
export function ExportConfig(extras) {
  return invoke("export_config", { extras });
}
export function FileExists(absPath) {
  return invoke("file_exists", { absPath });
}
export function FilesExist(root, paths) {
  return invoke("files_exist", { root, paths });
}
export function ListFolder(root, path) {
  return invoke("list_folder", { root, path });
}
export function LocatePath(root, path) {
  return invoke("locate_path", { root, path });
}
export function ListDirEntries(root, rel) {
  return invoke("list_dir_entries", { root, rel });
}
export function ListDirFiles(root) {
  return invoke("list_dir_files", { root });
}
export function SearchFiles(root, query, options, filters, replacement, token) {
  return invoke("search_files", { root, query, options, filters, replacement, token });
}
export function CancelFileSearch(root, token) {
  return invoke("cancel_file_search", { root, token });
}
export function ReplaceInFiles(root, query, options, replacement, paths, at, token) {
  return invoke("replace_in_files", { root, query, options, replacement, paths, at, token });
}
export function UndoReplace(root, token) {
  return invoke("undo_replace", { root, token });
}
export function ListDirs(path) {
  return invoke("list_dirs", { path });
}
export function FocusDetachedWindow(projectName) {
  return invoke("focus_detached_window", { projectName });
}
export function SetQuickTerminal(enabled, key) {
  return invoke("set_quick_terminal", { enabled, key });
}
export function QuickTerminalStatus() {
  return invoke("quick_terminal_status");
}
export function QuickTerminalCwd() {
  return invoke("quick_terminal_cwd");
}
export function HideQuickTerminal() {
  return invoke("hide_quick_terminal");
}
export function QuickTerminalProject() {
  return invoke("quick_terminal_project");
}
export function KeepQuickTerminal(id) {
  return invoke("keep_quick_terminal", { id });
}
export function FocusMainWindow(project, view, addProject) {
  return invoke("focus_main_window", { project, view, addProject });
}
export function GenerateActionYAML(projectName, cli, model, effort, fast, userPrompt, currentYAML, genId = "") {
  return invoke("generate_action_yaml", { projectName, cli, model, effort, fast, userPrompt, currentYaml: currentYAML, genId });
}
export function GenerateBranchName(projectName, cwd, cli, model, effort, fast, genId = "") {
  return invoke("generate_branch_name", { projectName, cwd, cli, model, effort, fast, genId });
}
export function GenerateCommitMessage(projectName, cwd, cli, model, effort, fast, files, taskDescription, genId = "", parts = undefined) {
  return invoke("generate_commit_message", { projectName, cwd, cli, model, effort, fast, files, taskDescription, genId, parts });
}
export function GenerateCommitSplit(projectName, cwd, cli, model, effort, fast, files, taskDescription, genId, parts) {
  return invoke("generate_commit_split", { projectName, cwd, cli, model, effort, fast, files, taskDescription, genId, parts });
}
export function GeneratePRDescription(projectName, cwd, cli, model, effort, fast, base, genId = "") {
  return invoke("generate_pr_description", { projectName, cwd, cli, model, effort, fast, base, genId });
}
export function GenerateProjectConfig(projectName, cli, extraPrompt, genId = "") {
  return invoke("generate_project_config", { projectName, cli, extraPrompt, genId });
}
export function GeneratePRTitle(projectName, cwd, cli, model, effort, fast, base, genId = "") {
  return invoke("generate_pr_title", { projectName, cwd, cli, model, effort, fast, base, genId });
}
export function GetMsysMounts() {
  return invoke("get_msys_mounts");
}
export function GetPlatform() {
  return invoke("get_platform");
}
export function GetProject(name) {
  return invoke("get_project", { name });
}
export function GetServiceLogs(projectName, paneIndex, lines) {
  return invoke("get_service_logs", { projectName, paneIndex, lines });
}
export function GetSuggestedPorts(project) {
  return invoke("get_suggested_ports", { project });
}
export function GetVersion() {
  return invoke("get_version");
}
export function CrashReportConfig() {
  return invoke("crash_report_config");
}
export function CrashReportsAllowed() {
  return invoke("crash_reports_allowed");
}
export function DailyPingAvailable() {
  return invoke("daily_ping_available");
}
export function AddingProject() {
  return invoke("adding_project");
}
export function GitAbortMerge(cwd) {
  return invoke("git_abort_merge", { cwd });
}
export function GitShowPrefix(cwd) {
  return invoke("git_show_prefix", { cwd });
}
export function GitChangedFiles(cwd) {
  return invoke("git_changed_files", { cwd });
}
export function GitChangedFilesRef(cwd, base) {
  return invoke("git_changed_files_ref", { cwd, base });
}
export function GitChangedFilesStaged(cwd) {
  return invoke("git_changed_files_staged", { cwd });
}
export function GitCommit(cwd, message, files) {
  return invoke("git_commit", { cwd, message, files });
}
export function GitCommitChecked(cwd, message, files, amend, skipHooks) {
  return invoke("git_commit_checked", { cwd, message, files, amend, skipHooks });
}
export function GitCommitParts(cwd, message, files, parts, amend, skipHooks) {
  return invoke("git_commit_parts", { cwd, message, files, parts, amend, skipHooks });
}
export function GitFileParts(cwd, path) {
  return invoke("git_file_parts", { cwd, path });
}
export function GitAmendCommit(cwd, message, files, hash) {
  return invoke("git_amend_commit", { cwd, message, files, hash });
}
export function GitUndoCommit(cwd, hash) {
  return invoke("git_undo_commit", { cwd, hash });
}
export function GitRedoCommit(cwd, hash) {
  return invoke("git_redo_commit", { cwd, hash });
}
export function GitScanSecrets(cwd, files, parts) {
  return invoke("git_scan_secrets", { cwd, files, parts });
}
export function GitCommitCount(cwd, from, to) {
  return invoke("git_commit_count", { cwd, from, to });
}
export function CopyOnlyHere(cwd, ignored) {
  return invoke("copy_only_here", { cwd, ignored });
}
export function GitDefaultBranch(cwd) {
  return invoke("git_default_branch", { cwd });
}
export function GitDiff(cwd, files) {
  return invoke("git_diff", { cwd, files });
}
export function GitDiffBranch(cwd, base) {
  return invoke("git_diff_branch", { cwd, base });
}
export function GitFileDiff(cwd, path, status) {
  return invoke("git_file_diff", { cwd, path, status });
}
export function GitFileDiffs(cwd, files, source, base, head) {
  return invoke("git_file_diffs", { cwd, files, source, base, head });
}
export function GitImageVersion(cwd, file, side, source, base, head, maxBytes) {
  return invoke("git_image_version", { cwd, file, side, source, base, head, maxBytes });
}
export function GitFileDiffRef(cwd, path, base) {
  return invoke("git_file_diff_ref", { cwd, path, base });
}
export function GitFileDiffStaged(cwd, path) {
  return invoke("git_file_diff_staged", { cwd, path });
}
export function GitDiscardAll(cwd) {
  return invoke("git_discard_all", { cwd });
}
export function GitDiscardFiles(cwd, files) {
  return invoke("git_discard_files", { cwd, files });
}
export function GitDiscarded(cwd) {
  return invoke("git_discarded", { cwd });
}
export function GitRestoreDiscarded(cwd, id) {
  return invoke("git_restore_discarded", { cwd, id });
}
export function WorktreeFiles(name) {
  return invoke("worktree_files", { name });
}
export function SetWorktreeFiles(name, copy, link) {
  return invoke("set_worktree_files", { name, copy, link });
}
export function GitFetchAll(cwd, flags) {
  return invoke("git_fetch_all", { cwd, flags });
}
export function GitLogBranch(cwd, base) {
  return invoke("git_log_branch", { cwd, base });
}
export function GitRecentCommits(cwd, limit) {
  return invoke("git_recent_commits", { cwd, limit });
}
export function GitShowCommit(cwd, hash) {
  return invoke("git_show_commit", { cwd, hash });
}
export function GitHistory(cwd, skip, limit) {
  return invoke("git_history", { cwd, skip, limit });
}
export function GitHistorySearch(cwd, query) {
  return invoke("git_history_search", { cwd, query });
}
export function ListTerminalLooks() {
  return invoke("list_terminal_looks");
}
export function GitBranchBase(cwd) {
  return invoke("git_branch_base", { cwd });
}
export function GitLastTurn(cwd) {
  return invoke("git_last_turn", { cwd });
}
export function GitFileMarks(cwd, files, source, base, head) {
  return invoke("git_file_marks", { cwd, files, source, base, head });
}
export function GitCommitFiles(cwd, hash) {
  return invoke("git_commit_files", { cwd, hash });
}
export function GitCommitFilePatch(cwd, hash, path, oldPath) {
  return invoke("git_commit_file_patch", { cwd, hash, path, oldPath: oldPath ?? null });
}
export function CopyMergePreview(name) {
  return invoke("copy_merge_preview", { name });
}
export function CopyMergeIntoOriginal(name) {
  return invoke("copy_merge_into_original", { name });
}
export function GitMerge(cwd, branch) {
  return invoke("git_merge", { cwd, branch });
}
export function GitMergeConflicts(cwd) {
  return invoke("git_merge_conflicts", { cwd });
}
export function GitMergeState(cwd) {
  return invoke("git_merge_state", { cwd });
}
export function GitTakeConflictSide(cwd, path, side) {
  return invoke("git_take_conflict_side", { cwd, path, side });
}
export function GitMarkConflictResolved(cwd, path) {
  return invoke("git_mark_conflict_resolved", { cwd, path });
}
export function GitContinueMerge(cwd) {
  return invoke("git_continue_merge", { cwd });
}
export function GitStopConflictAI(cwd) {
  return invoke("git_stop_conflict_ai", { cwd });
}
export function GitAutoPull(cwd) {
  return invoke("git_auto_pull", { cwd });
}
export function GitAutoPullLast(cwd) {
  return invoke("git_auto_pull_last", { cwd });
}
export function GitAutoPullUndo(cwd) {
  return invoke("git_auto_pull_undo", { cwd });
}
export function GitOriginStatus(cwd, fetch) {
  return invoke("git_origin_status", { cwd, fetch });
}
export function ProjectRowStats(cwd, sinceBranch) {
  return invoke("project_row_stats", { cwd, sinceBranch });
}
export function WatchOriginRefs(roots) {
  return invoke("watch_origin_refs", { roots });
}
export function GitPruneRemotes(cwd) {
  return invoke("git_prune_remotes", { cwd });
}
export function GitPush(cwd, flags) {
  return invoke("git_push", { cwd, flags });
}
export function GitPushRebasing(cwd, flags) {
  return invoke("git_push_rebasing", { cwd, flags });
}
export function GitStatus(cwd) {
  return invoke("git_status", { cwd });
}
export function GitDiffStat(cwd) {
  return invoke("git_diff_stat", { cwd });
}
export function GitFileLineCounts(cwd) {
  return invoke("git_file_line_counts", { cwd });
}
export function ImportConfig(path, replace) {
  return invoke("import_config", { path, replace });
}
export function PreviewImport() {
  return invoke("preview_import");
}
export function LocateImportedProject(project, folder) {
  return invoke("locate_imported_project", { project, folder });
}
export function ProjectFolderGone(name) {
  return invoke("project_folder_gone", { name });
}
export function InstallKokoro() {
  return invoke("install_kokoro");
}
export function InstallPhonon() {
  return invoke("install_phonon");
}
export function VideoSetupCheck() {
  return invoke("video_setup_check");
}
export function VideoSetupInstall(part) {
  return invoke("video_setup_install", { part });
}
export function VideoSettingsInfo() {
  return invoke("video_settings_info");
}
export function VideoSetKey(provider, key) {
  return invoke("video_set_key", { provider, key });
}
export function VideoClearKey(provider) {
  return invoke("video_clear_key", { provider });
}
export function VideoVoices(model) {
  return invoke("video_voices", { model });
}
export function VideoVoiceSample(voice) {
  return invoke("video_voice_sample", { voice });
}
export function InstallCli() {
  return invoke("install_cli");
}
export function CliInstallStatus() {
  return invoke("cli_install_status");
}
export function AgentSkillStatus() {
  return invoke("agent_skill_status");
}
export function InstallAgentSkill() {
  return invoke("install_agent_skill");
}
export function RefreshAgentTools() {
  return invoke("refresh_agent_tools");
}
export function InstallUpdate() {
  return invoke("install_update");
}
export function RollbackUpdate() {
  return invoke("rollback_update");
}
export function CancelUpdate() {
  return invoke("cancel_update");
}
export function ScheduledUpdate() {
  return invoke("scheduled_update");
}
export function CancelScheduledUpdate() {
  return invoke("cancel_scheduled_update");
}
export function ScheduleUpdate() {
  return invoke("schedule_update");
}
export function TakeUpdateNote() {
  return invoke("take_update_note");
}
export function UpdateImpact() {
  return invoke("update_impact");
}
export function ReleaseNotes(since, until) {
  return invoke("release_notes", { since, until });
}
export function ServicesBuild() {
  return invoke("services_build");
}
export function RestartServices() {
  return invoke("restart_services");
}
export function IsTerminalRemote(id) {
  return invoke("is_terminal_remote", { id });
}
export function TerminalSignIn(id) {
  return invoke("terminal_sign_in", { id });
}
export function TerminalExists(id) {
  return invoke("terminal_exists", { id });
}
export function AdoptTerminal(id) {
  return invoke("adopt_terminal", { id });
}
export function ShowTerminal(id) {
  return invoke("show_terminal", { id });
}
export function TerminalEnding(id) {
  return invoke("terminal_ending", { id });
}
export function UnclaimedTerminals(project) {
  return invoke("unclaimed_terminals", { project });
}
export function RunningCommands() {
  return invoke("running_commands");
}
export function TerminalsSurviveQuit() {
  return invoke("terminals_survive_quit");
}
export function ListProjectTerminals(projectName, withTabs) {
  return invoke("list_project_terminals", { projectName, withTabs });
}
// `account`: the Claude account the "account" op moves a tab to.
export function MoveTerminal(id, to) {
  return invoke("move_terminal", { id, to });
}
export function TerminalTabOp(projectName, op, id, label, emoji, order, account) {
  return invoke("terminal_tab_op", { projectName, op, id, label, emoji, order, account });
}
export function AnswerTabRequest(request, answer) {
  return invoke("answer_tab_request", { request, answer });
}
export function AgentAsks(terminalId) {
  return invoke("agent_asks", { terminalId });
}
export function TerminalUnsentText(id, from, unsent) {
  return invoke("terminal_unsent_text", { id, from, unsent });
}
export function ListBranches(cwd) {
  return invoke("list_branches", { cwd });
}
export function ListDetachedProjects() {
  return invoke("list_detached_projects");
}
export function ListOpenInTargets() {
  return invoke("list_open_in_targets");
}
export function ListPortForwards(project) {
  return invoke("list_port_forwards", { project });
}
export function ListProjects() {
  return invoke("list_projects");
}
export function ListJobs(project) {
  return invoke("list_jobs", { project });
}
export function RunJobNow(project, jobId) {
  return invoke("run_job_now", { project, jobId });
}
export function SetJobEnabled(project, jobId, enabled) {
  return invoke("set_job_enabled", { project, jobId, enabled });
}
export function StopJobRun(project, jobId) {
  return invoke("stop_job_run", { project, jobId });
}
export function TakeOverJobRun(project, jobId) {
  return invoke("take_over_job_run", { project, jobId });
}
export function ContinueJobRun(project, jobId, at) {
  return invoke("continue_job_run", { project, jobId, at });
}
export function SendJobFollowup(project, jobId, at, message, agent, model, effort) {
  return invoke("send_job_followup", { project, jobId, at, message, agent, model, effort });
}
export function AnswerJobQuestion(project, jobId, askId, answers) {
  return invoke("answer_job_question", { project, jobId, askId, answers });
}
export function DismissJobQuestion(project, jobId, askId) {
  return invoke("dismiss_job_question", { project, jobId, askId });
}
export function ClearJobState(project, jobId, deleteCopies) {
  return invoke("clear_job_state", { project, jobId, deleteCopies });
}
export function ClearJobStateGlobal(jobId, deleteCopies) {
  return invoke("clear_job_state_global", { jobId, deleteCopies });
}
export function DeleteJobHistory(project, jobId, at, thread, deleteCopies) {
  return invoke("delete_job_history", { project, jobId, at, thread, deleteCopies });
}
export function JobHistory(project, jobId) {
  return invoke("job_history", { project, jobId });
}
export function JobLiveOutput(project, jobId) {
  return invoke("job_live_output", { project, jobId });
}
export function TestJobCheck(project, check) {
  return invoke("test_job_check", { project, check });
}
export function DrainPendingJobTasks() {
  return invoke("drain_pending_job_tasks");
}
export function ListAllJobs() {
  return invoke("list_all_jobs");
}
export function MarkJobSeen(project, jobId, at) {
  return invoke("mark_job_seen", { project, jobId, at });
}
export function MarkAllJobsSeen() {
  return invoke("mark_all_jobs_seen");
}
export function PauseJobs(until) {
  return invoke("pause_jobs", { until });
}
export function ResumeJobs() {
  return invoke("resume_jobs");
}
export function SkipJobRun(project, jobId, seen) {
  return invoke("skip_job_run", { project, jobId, seen });
}
export function UnskipJobRun(project, jobId) {
  return invoke("unskip_job_run", { project, jobId });
}
export function ListSSHHosts() {
  return invoke("list_ssh_hosts");
}
export function CheckSSHProject(id, ssh, trustHost) {
  return invoke("check_ssh_project", { id, ssh, trustHost });
}
export function SSHListFolders(id, ssh, path, orHome, trustHost) {
  return invoke("ssh_list_folders", { id, ssh, path, orHome, trustHost });
}
export function CancelSSHListFolders(id) {
  return invoke("cancel_ssh_list_folders", { id });
}
export function FreeProjectName(name) {
  return invoke("free_project_name", { name });
}
export function ListMonospaceFonts() {
  return invoke("list_monospace_fonts");
}
export function ListSystemSounds() {
  return invoke("list_system_sounds");
}
export function ListTemplates() {
  return invoke("list_templates");
}
export function LoadGroups() {
  return invoke("load_groups");
}
export function LoadComposerActions() {
  return invoke("load_composer_actions");
}
export function LoadGenerators() {
  return invoke("load_generators");
}
export function SaveComposerActions(actions) {
  return invoke("save_composer_actions", { actions });
}
export function SaveGeneratorIcon(srcPath, id) {
  return invoke("save_generator_icon", { srcPath, id });
}
export function SaveGenerators(g) {
  return invoke("save_generators", { g });
}
export function LoadWorkStatuses() {
  return invoke("load_work_statuses");
}
export function SaveWorkStatuses(doc) {
  return invoke("save_work_statuses", { doc });
}
export function LoadClaudeAccounts() {
  return invoke("load_claude_accounts");
}
export function SaveClaudeAccounts(a) {
  return invoke("save_claude_accounts", { a });
}
export function RemoveClaudeAccount(id, keepConversations) {
  return invoke("remove_claude_account", { id, keepConversations });
}
export function ClaudeAccountConversations(id) {
  return invoke("claude_account_conversations", { id });
}
export function ClaudeAccountsStatus() {
  return invoke("claude_accounts_status");
}
export function ClaudeAccountUsage() {
  return invoke("claude_account_usage");
}
export function StartClaudeLogin(accountId) {
  return invoke("start_claude_login", { accountId });
}
export function CodexAccounts() {
  return invoke("codex_accounts");
}
export function SaveCodexAccounts(accounts, mainLabel) {
  return invoke("save_codex_accounts", { accounts, mainLabel });
}
export function RemoveCodexAccount(id) {
  return invoke("remove_codex_account", { id });
}
export function StartCodexLogin(accountId) {
  return invoke("start_codex_login", { accountId });
}
export function MessageHistoryQuery(input) {
  return invoke("message_history_query", { input });
}
export function MessageHistoryAdd(message) {
  return invoke("message_history_add", { message });
}
export function MediaHttpBase() {
  return invoke("media_http_base");
}
export function BannersKeptOff() {
  return invoke("banners_kept_off", {});
}
export function TestBanner() {
  return invoke("test_banner", {});
}
export function OpenNotificationSettings() {
  return invoke("open_notification_settings", {});
}
export function NotifyUnattended(title, body, event) {
  return invoke("notify_unattended", { title, body, event });
}
export function TodosList() {
  return invoke("todos_list");
}
export function TodosPutBack(todos, order) {
  return invoke("todos_put_back", { todos, order });
}
export function TodoAdd(project, text, nextOn) {
  return invoke("todo_add", { project, text, nextOn });
}
export function TodoUpdate(id, change) {
  return invoke("todo_update", { id, change });
}
export function TodoMove(id, before, after) {
  return invoke("todo_move", { id, before: before ?? null, after: after ?? null });
}
export function TodoRunFiles(cwd, session, terminal, since, until) {
  return invoke("todo_run_files", { cwd, session, terminal, since, until });
}
export function TodoRemove(id) {
  return invoke("todo_remove", { id });
}
export function SendLaterList() {
  return invoke("send_later_list");
}
export function SendLaterAdd(prompt) {
  return invoke("send_later_add", { prompt });
}
export function SendLaterReschedule(id, dueAt, kind, repeatMs) {
  return invoke("send_later_reschedule", { id, dueAt, kind, repeatMs });
}
export function SendLaterSendNow(id) {
  return invoke("send_later_send_now", { id });
}
export function SendLaterRemove(id) {
  return invoke("send_later_remove", { id });
}
export function SendLaterPauseQueue(historyKey) {
  return invoke("send_later_pause_queue", { historyKey });
}
export function SendLaterResumeQueue(historyKey) {
  return invoke("send_later_resume_queue", { historyKey });
}
export function SendLaterReorderQueue(historyKey, ids) {
  return invoke("send_later_reorder_queue", { historyKey, ids });
}
export function SendLaterEdit(id, editing) {
  return invoke("send_later_edit", { id, editing });
}
export function SendLaterSave(id, text, images) {
  return invoke("send_later_save", { id, text, images });
}
export function SendLaterSent(id) {
  return invoke("send_later_sent", { id });
}
export function RunAfterList() {
  return invoke("run_after_list");
}
export function RunAfterArm(wait) {
  return invoke("run_after_arm", { wait });
}
export function RunAfterUpdate(project, action, now, state) {
  return invoke("run_after_update", { project, action, now, state });
}
export function RunAfterTake(project, action) {
  return invoke("run_after_take", { project, action });
}
export function BackgroundActionRuns(projectName) {
  return invoke("background_action_runs", { projectName });
}
export function TerminalForegroundCommand(id) {
  return invoke("terminal_foreground_command", { id });
}
export function TerminalAtPrompt(id) {
  return invoke("terminal_at_prompt", { id });
}
export function TerminalFolder(id) {
  return invoke("terminal_folder", { id });
}
export function MessageHistorySaveDraft(message) {
  return invoke("message_history_save_draft", { message });
}
export function MessageHistoryToggleFavorite(id, scope) {
  return invoke("message_history_toggle_favorite", { id, scope });
}
export function MessageHistoryDelete(id, scope) {
  return invoke("message_history_delete", { id, scope });
}
export function MessageHistoryRestore(message) {
  return invoke("message_history_restore", { message });
}
export function MessageHistoryClear(scope, terminalId, projectName, terminalLabel, originalProject) {
  return invoke("message_history_clear", { scope, terminalId, projectName, terminalLabel, originalProject });
}
export function MessageHistoryFolders() {
  return invoke("message_history_folders");
}
export function MessageHistoryCreateFolder(name) {
  return invoke("message_history_create_folder", { name });
}
export function MessageHistoryRenameFolder(id, name) {
  return invoke("message_history_rename_folder", { id, name });
}
export function MessageHistoryDeleteFolder(id) {
  return invoke("message_history_delete_folder", { id });
}
export function MessageHistorySetFolder(messageId, folderId, scope) {
  return invoke("message_history_set_folder", { messageId, folderId, scope });
}
export function LoadSettings() {
  return invoke("load_settings");
}
export function RemoteState() {
  return invoke("remote_state");
}
export function RemoteSetConfig(enabled, port, tailscale) {
  return invoke("remote_set_config", { enabled, port, tailscale });
}
export function TailnetState() {
  return invoke("tailnet_state");
}
export function TailnetSetEnabled(enabled) {
  return invoke("tailnet_set_enabled", { enabled });
}
export function TailnetSignIn() {
  return invoke("tailnet_sign_in");
}
export function TailnetSignOut() {
  return invoke("tailnet_sign_out");
}
export function RemoteStartPairing() {
  return invoke("remote_start_pairing");
}
export function RemoteRevokeDevice(id) {
  return invoke("remote_revoke_device", { id });
}
// `project` routes the call to the computer the tab runs on.
export function RemoteTabPhones(project) {
  return invoke("remote_tab_phones", { project });
}
export function RemoteOpenOnPhone(project, terminalId, device) {
  return invoke("remote_open_on_phone", { project, terminalId, device });
}
export function RemoteRenameDevice(id, name) {
  return invoke("remote_rename_device", { id, name });
}
export function RemoteSetKeepAwake(enabled) {
  return invoke("remote_set_keep_awake", { enabled });
}
export function RemoteSetOpenFromPhone(enabled) {
  return invoke("remote_set_open_from_phone", { enabled });
}
export function KeepAwakeState() {
  return invoke("keep_awake_state");
}
export function KeepAwakeSet(mode, minutes) {
  return invoke("keep_awake_set", { mode, minutes });
}
export function KeepAwakeSetPrefs(prefs) {
  return invoke("keep_awake_set_prefs", { prefs });
}
export function KeepAwakeLock() {
  return invoke("keep_awake_lock");
}
export function KeepAwakeLid() {
  return invoke("keep_awake_lid");
}
export function LoginItemState() {
  return invoke("login_item_state");
}
export function LoginItemSet(enabled) {
  return invoke("login_item_set", { enabled });
}
export function RemoteRespondPairRequest(requestId, allow) {
  return invoke("remote_respond_pair_request", { requestId, allow });
}
export function RemoteTakeRestoreRequests() {
  return invoke("remote_take_restore_requests");
}
export function RemoteSetTerminalLabels(project, labels) {
  return invoke("remote_set_terminal_labels", { project, labels });
}
export function RemoteSetAgentOptions(agents) {
  return invoke("remote_set_agent_options", { agents });
}
export function RemoteSetComposerDraft(id, text, todo) {
  return invoke("remote_set_composer_draft", { id, text, todo });
}
export function RemoteTakeRunActions() {
  return invoke("remote_take_run_actions");
}
export function TerminalPresentControl(id, realmKind, realmId, label) {
  return invoke("terminal_present_control", { id, realmKind, realmId, label });
}
export function TerminalUnpresentControl(id, realmKind, realmId) {
  return invoke("terminal_unpresent_control", { id, realmKind, realmId });
}
export function TerminalClaimControl(id, realmKind, realmId, label) {
  return invoke("terminal_claim_control", { id, realmKind, realmId, label });
}
export function TerminalControlOwner(id) {
  return invoke("terminal_control_owner", { id });
}
export function LoadTerminals() {
  return invoke("load_terminals");
}
export function NotesAddDraftFile(project, chatID, id, file) {
  return invoke("notes_add_draft_file", { project, chatId: chatID, id, file });
}
export function NotesAddMessage(project, chatID, text, attachments) {
  return invoke("notes_add_message", { project, chatId: chatID, text, attachments });
}
export function NotesCreateChat(project, title) {
  return invoke("notes_create_chat", { project, title });
}
export function NotesDeleteChat(project, chatID) {
  return invoke("notes_delete_chat", { project, chatId: chatID });
}
export function NotesDeleteMessage(project, id) {
  return invoke("notes_delete_message", { project, id });
}
export function NotesEditMessage(project, id, text) {
  return invoke("notes_edit_message", { project, id, text });
}
export function NotesListChats(project) {
  return invoke("notes_list_chats", { project });
}
export function NotesListDrafts(project) {
  return invoke("notes_list_drafts", { project });
}
export function NotesListMessages(project, chatID, limit, beforeID) {
  return invoke("notes_list_messages", { project, chatId: chatID, limit, beforeId: beforeID });
}
export function NotesReadAttachment(project, hash) {
  return invoke("notes_read_attachment", { project, hash });
}
export function NotesReadFileAsInput(path, maxBytes) {
  return invoke("notes_read_file_as_input", { path, maxBytes });
}
export function NotesRemoveDraftFiles(project, ids) {
  return invoke("notes_remove_draft_files", { project, ids });
}
export function NotesRenameChat(project, chatID, title) {
  return invoke("notes_rename_chat", { project, chatId: chatID, title });
}
export function NotesSetChatPinned(project, chatID, pinned) {
  return invoke("notes_set_chat_pinned", { project, chatId: chatID, pinned });
}
export function NotesSaveAttachment(project, hash, name) {
  return invoke("notes_save_attachment", { project, hash, name });
}
export function NotesSaveAttachmentData(name, data) {
  return invoke("notes_save_attachment_data", { name, data });
}
export function NotesSaveDraftText(project, chatID, text) {
  return invoke("notes_save_draft_text", { project, chatId: chatID, text });
}
export function NotesSearch(project, query, limit) {
  return invoke("notes_search", { project, query, limit });
}
export function NotesMentions(project, query, limit) {
  return invoke("notes_mentions", { project, query, limit });
}
export function NotesSearchOthers(project, query, limit) {
  return invoke("notes_search_others", { project, query, limit });
}
export function OpenFileInEditor(editorID, absPath, line, col, edit) {
  return invoke("open_file_in_editor", { editorId: editorID, absPath, line, col, edit });
}
export function OpenIn(targetID, projectPath) {
  return invoke("open_in", { targetId: targetID, projectPath });
}
export function OpenPathInDefaultApp(absPath) {
  return invoke("open_path_in_default_app", { absPath });
}
export function PauseTTS() {
  return invoke("pause_tts");
}
export function PlaySoundPreview(name, event) {
  return invoke("play_sound_preview", { name, event });
}
export function PickFiles() {
  return invoke("pick_files");
}
export function PickAudioFile() {
  return invoke("pick_audio_file");
}
export function PickImageFile() {
  return invoke("pick_image_file");
}
export function PullBranch(cwd, strategy, flags) {
  return invoke("pull_branch", { cwd, strategy, flags });
}
export function QuitApp(keep) {
  return invoke("quit_app", { keep });
}
export function QuitRequestHeard(seq) {
  return invoke("quit_request_heard", { seq });
}
export function ReadBranchNameInstructions() {
  return invoke("read_branch_name_instructions");
}
export function ReadClipboardFiles() {
  return invoke("read_clipboard_files");
}
export function ReadClipboardImage() {
  return invoke("read_clipboard_image");
}
export function ReadClipboardText(full) {
  return invoke("read_clipboard_text", full ? { full: true } : undefined);
}
export function ReadCommitInstructions() {
  return invoke("read_commit_instructions");
}
export function ReadConfig(name) {
  return invoke("read_config", { name });
}
export function ReadProjectFile(root, rel) {
  return invoke("read_project_file", { root, rel });
}
export function ReadHostFile(root, rel, maxBytes) {
  return invoke("read_host_file", { root, rel, maxBytes });
}
export function HtmlPreviewRoot(path) {
  return invoke("html_preview_root", { path });
}
export function CreateProjectEntry(root, rel, isDir) {
  return invoke("create_project_entry", { root, rel, isDir });
}
export function RenameProjectEntry(root, from, to) {
  return invoke("rename_project_entry", { root, from, to });
}
export function TrashProjectEntry(root, rel) {
  return invoke("trash_project_entry", { root, rel });
}
export function RevealInFinder(absPath) {
  return invoke("reveal_in_finder", { absPath });
}
export function ReadFile(absPath) {
  return invoke("read_file", { absPath });
}
export function ReadGlobalConfig() {
  return invoke("read_global_config");
}
export function ListAgentCapabilities(cwd) {
  return invoke("list_agent_capabilities", { cwd });
}
export function ReadAgentCapability(path) {
  return invoke("read_agent_capability", { path });
}
export function WriteAgentCapability(path, content, baseline) {
  return invoke("write_agent_capability", { path, content, baseline });
}
export function CreateAgentSkill(cwd, root, name, content, manual) {
  return invoke("create_agent_skill", { cwd, root, name, content, manual });
}
export function UpdateAgentSkill(cwd, path, baseline, description, manual, instructions = null) {
  return invoke("update_agent_skill", { cwd, path, baseline, description, manual, instructions });
}
export function GenerateAgentSkill(cli, model, effort, fast, cwd, description, nameHint, genId = "") {
  return invoke("generate_agent_skill", { cli, model, effort, fast, cwd, description, nameHint, genId });
}
export function PreviewAgentSkillDelete(cwd, path) {
  return invoke("preview_agent_skill_delete", { cwd, path });
}
export function DeleteAgentSkill(cwd, path) {
  return invoke("delete_agent_skill", { cwd, path });
}
export function ReadMemorySessions(project) {
  return invoke("read_memory_sessions", { project });
}
export function ReadPRDescriptionInstructions() {
  return invoke("read_pr_description_instructions");
}
export function ReadPRTitleInstructions() {
  return invoke("read_pr_title_instructions");
}
export function ReadProjectInstructions(project, key) {
  return invoke("read_project_instructions", { project, key });
}
export function ReadRepoRules(project) {
  return invoke("read_repo_rules", { project });
}
export function SetUseGlobalInstructions(project, on) {
  return invoke("set_use_global_instructions", { project, on });
}
export function ReadRepoConfig(name) {
  return invoke("read_repo_config", { name });
}
export function ReadTemplate(name) {
  return invoke("read_template", { name });
}
export function RemovePortForward(project, localPort) {
  return invoke("remove_port_forward", { project, localPort });
}
export function ArchiveProject(name) {
  return invoke("archive_project", { name });
}
export function UnarchiveProject(name) {
  return invoke("unarchive_project", { name });
}
export function ArchivePreview(name) {
  return invoke("archive_preview", { name });
}
// `machine` routes the call: "" for this machine, a peer marker for a paired one.
export function ListArchivedProjects(machine) {
  return invoke("list_archived_projects", { machine });
}
export function ProjectDiskSize(name) {
  return invoke("project_disk_size", { name });
}
export function ProjectSizeBreakdown(name) {
  return invoke("project_size_breakdown", { name });
}
export function FreeProjectSpace(name) {
  return invoke("free_project_space", { name });
}
export function DuplicateSpace(name, worktree) {
  return invoke("duplicate_space", { name, worktree });
}
export function CopySpace(name) {
  return invoke("copy_space", { name });
}
export function CopyUsed(name, days) {
  return invoke("copy_used", { name, days });
}
export function FreeCopySpace(name) {
  return invoke("free_copy_space", { name });
}
export function DiskPlaces() {
  return invoke("disk_places");
}
export function DiskLook(place) {
  return invoke("disk_look", { place });
}
export function DiskClean(item) {
  return invoke("disk_clean", { item });
}
export function DiskCleanUnused(item, days) {
  return invoke("disk_clean_unused", { item, days });
}
export function DiskReset(item) {
  return invoke("disk_reset", { item });
}
export function DiskInUseSize(place) {
  return invoke("disk_in_use_size", { place });
}
export function DiskKeep(place, keep) {
  return invoke("disk_keep", { place, keep });
}
export function DiskPicks() {
  return invoke("disk_picks");
}
export function DiskPick(group, items, on) {
  return invoke("disk_pick", { group, items, on });
}
export function DiskPickAge(item, days) {
  return invoke("disk_pick_age", { item, days });
}
export function DiskResetPicks() {
  return invoke("disk_reset_picks");
}
export function DiskAddFolder(path) {
  return invoke("disk_add_folder", { path });
}
export function DiskForgetFolder(place) {
  return invoke("disk_forget_folder", { place });
}
export function DiskWait(place, on) {
  return invoke("disk_wait", { place, on });
}
export function DiskWaiting() {
  return invoke("disk_waiting");
}
export function DiskNote(at, cleaned) {
  return invoke("disk_note", { at, cleaned });
}
export function DiskHistory() {
  return invoke("disk_history");
}
export function DiskChecked(sizes) {
  return invoke("disk_checked", { sizes });
}
export function DiskLargest() {
  return invoke("disk_largest");
}
export function DiskOpenWorktree(item) {
  return invoke("disk_open_worktree", { item });
}
export function DiskSimulatorApps(item) {
  return invoke("disk_simulator_apps", { item });
}
export function DiskOthers() {
  return invoke("disk_others");
}
export function DiskOtherParts(id) {
  return invoke("disk_other_parts", { id });
}
export function DiskOtherSize(id) {
  return invoke("disk_other_size", { id });
}
export function DiskAuto() {
  return invoke("disk_auto");
}
export function DiskAutoNow() {
  return invoke("disk_auto_now");
}
export function DiskLow() {
  return invoke("disk_low");
}
export function DiskOutlook() {
  return invoke("disk_outlook");
}
export function MachineDiskSpace() {
  return invoke("machine_disk_space");
}
export function RemoveProject(name, keepBranch = false) {
  return invoke("remove_project", { name, keepBranch });
}
export function RemoveProjectCascade(name) {
  return invoke("remove_project_cascade", { name });
}
export function RemoveProjects(names) {
  return invoke("remove_projects", { names });
}
export function RenameBranch(cwd, oldName, newName) {
  return invoke("rename_branch", { cwd, oldName, newName });
}
export function RenameMemorySession(project, name, newName) {
  return invoke("rename_memory_session", { project, name, newName });
}
export function RenameTemplate(oldName, newName) {
  return invoke("rename_template", { oldName, newName });
}
export function ReorderProjects(order) {
  return invoke("reorder_projects", { order });
}
export function ResetClaudeHooks() {
  return invoke("reset_claude_hooks");
}
export function ResizeTerminal(id, cols, rows) {
  return invoke("resize_terminal", { id, cols, rows });
}
export function ResolveMergeConflictsWithAI(projectName, cwd, cli, model, effort, fast, genId = "") {
  return invoke("resolve_merge_conflicts_with_ai", { projectName, cwd, cli, model, effort, fast, genId });
}
// `projectName` only routes the call: another Mac's project frees the port there.
export function ResolvePortConflict(c, projectName) {
  return invoke("resolve_port_conflict", { c, projectName });
}
export function StopRestartingService(name, serviceName) {
  return invoke("stop_restarting_service", { name, serviceName });
}
export function RestartProjectService(name, serviceName) {
  return invoke("restart_project_service", { name, serviceName });
}
export function RestoreDetachedWindows() {
  return invoke("restore_detached_windows");
}
export function ResumeTTS() {
  return invoke("resume_tts");
}
export function RunAction(projectName, actionName, inputValues, runId, failedOnly) {
  return invoke("run_action", { projectName, actionName, inputValues, runId, failedOnly });
}
export function RunActionBackground(projectName, actionName, inputValues, runId) {
  return invoke("run_action_background", { projectName, actionName, inputValues, runId });
}
export function RunCommand(projectName, cmd, runId, failedOnly) {
  return invoke("run_command", { projectName, cmd, runId, failedOnly });
}
export function StopCommand(projectName, runId) {
  return invoke("stop_command", { projectName, runId });
}
export function SaveBranchNameInstructions(content) {
  return invoke("save_branch_name_instructions", { content });
}
export function SaveClipboardImage(b64Data, mimeType) {
  return invoke("save_clipboard_image", { b64Data, mimeType });
}
export function SaveCommitInstructions(content) {
  return invoke("save_commit_instructions", { content });
}
export function SaveConfig(name, content) {
  return invoke("save_config", { name, content });
}
export function SaveGlobalConfig(content) {
  return invoke("save_global_config", { content });
}
export function SaveGroups(groups) {
  return invoke("save_groups", { groups });
}
export function SavePRDescriptionInstructions(content) {
  return invoke("save_pr_description_instructions", { content });
}
export function SavePRTitleInstructions(content) {
  return invoke("save_pr_title_instructions", { content });
}
export function SaveProjectInstructions(project, key, content) {
  return invoke("save_project_instructions", { project, key, content });
}
export function SaveRepoConfig(name, content) {
  return invoke("save_repo_config", { name, content });
}
export function SaveSettings(s) {
  return invoke("save_settings", { s });
}
export function SaveTemplate(name, content) {
  return invoke("save_template", { name, content });
}
export function SaveTerminals(c) {
  return invoke("save_terminals", { c });
}
export function DownloadProjectFile(id, root, rel) {
  return invoke("download_project_file", { id, root, rel });
}
export function CancelFileDownload(id) {
  return invoke("cancel_file_download", { id });
}
export function SaveTextFile(defaultName, content) {
  return invoke("save_text_file", { defaultName, content });
}
export function SaveWindowSize(width, height) {
  return invoke("save_window_size", { width, height });
}
export function SetInterfaceSize(size) {
  return invoke("set_interface_size", { size });
}
export function SearchBranches(cwd, query) {
  return invoke("search_branches", { cwd, query });
}
export function SetClipboardText(text) {
  return invoke("set_clipboard_text", { text });
}
export function SetProjectLabel(name, label) {
  return invoke("set_project_label", { name, label });
}
export function SetProjectAbout(name, about) {
  return invoke("set_project_about", { name, about });
}
export function LinkIcon(url) {
  return invoke("link_icon", { url });
}
export function SetWorkStatus(name, status) {
  return invoke("set_work_status", { name, status });
}
export function SetClaudeAccount(name, account) {
  return invoke("set_claude_account", { name, account });
}
export function SetCodexAccount(name, account) {
  return invoke("set_codex_account", { name, account });
}
export function SetAutoPull(name, value) {
  return invoke("set_auto_pull", { name, value });
}
export function SetClaudeAccountChoice(name, choice) {
  return invoke("set_claude_account_choice", { name, choice });
}
export function ClaudePoolState() {
  return invoke("claude_pool_state");
}
export function SetClaudePool(patch) {
  return invoke("set_claude_pool", { patch });
}
export function AcceptClaudePoolPick(key) {
  return invoke("accept_claude_pool_pick", { key });
}
export function ResumeClaudePool() {
  return invoke("resume_claude_pool");
}
export function TerminalClaudeAccount(id) {
  return invoke("terminal_claude_account", { id });
}
export function TerminalCodexAccount(id) {
  return invoke("terminal_codex_account", { id });
}
export function MoveClaudeTabToAccount(projectName, terminalId, sessionId, account) {
  return invoke("move_claude_tab_to_account", { projectName, terminalId, sessionId, account });
}
export function ClaudeLimitStop(terminalId) {
  return invoke("claude_limit_stop", { terminalId });
}
export function DismissClaudeLimitStop(terminalId) {
  return invoke("dismiss_claude_limit_stop", { terminalId });
}
export function MoveProjectRoot(name, newRoot) {
  return invoke("move_project_root", { name, newRoot });
}
export function StartLogStreaming(projectName, viewer) {
  return invoke("start_log_streaming", { projectName, viewer });
}
export function StartProject(name, profile) {
  return invoke("start_project", { name, profile });
}
export function StartProjectWithServices(name, services) {
  return invoke("start_project_with_services", { name, services });
}
export function StartService(projectName, paneIndex) {
  return invoke("start_service", { projectName, paneIndex });
}
// `tab` ({ label, emoji, color, actionName }) names the tab for another Mac that
// runs the terminal, which adopts it as a tab of its own; locally it's unused.
// `account`: the Claude account the user moved the tab to or picked for this
// session; `codexAccount`: the Codex one picked for it.
// `shell`: a plain terminal's shell, an id from ListShells or "default" (the
// project's, else this machine's); left out, the login shell every agent uses.
export function StartTerminal(projectName, sessionId, fixedAccount, tab, account, shell, codexAccount) {
  return invoke("start_terminal", { projectName, sessionId, fixedAccount, tab, account, shell, codexAccount });
}
export function ListShells(projectName) {
  return invoke("list_shells", { projectName });
}
export function StartTerminalForConfig(projectName, terminalName, fixedAccount, tab, account, codexAccount) {
  return invoke("start_terminal_for_config", { projectName, terminalName, fixedAccount, tab, account, codexAccount });
}
export function StartTerminalForRestore(projectName, terminalName, sessionId, account, tab) {
  return invoke("start_terminal_for_restore", { projectName, terminalName, sessionId, account, tab });
}
export function StartTerminalWithCwdEnv(projectName, cwd, env, sessionId, fixedAccount, tab, keep, quick, shell, account, codexAccount) {
  return invoke("start_terminal_with_cwd_env", { projectName, cwd, env, sessionId, fixedAccount, tab, keep, quick, shell, account, codexAccount });
}
export function SetOpenAIKey(key) {
  return invoke("set_openai_key", { key });
}
export function HasOpenAIKey() {
  return invoke("has_openai_key", {});
}
export function MailAccounts() {
  return invoke("mail_accounts", {});
}
export function MailAccountAdd(name, address, password) {
  return invoke("mail_account_add", { name, address, password });
}
export function MailAccountRemove(id) {
  return invoke("mail_account_remove", { id });
}
export function MailAccountUses() {
  return invoke("mail_account_uses", {});
}
export function MailSearchPreview(search, account) {
  return invoke("mail_search_preview", { search, account });
}
export function MailStopped() {
  return invoke("mail_stopped", {});
}
export function MailStoppedClose(id, slug) {
  return invoke("mail_stopped_close", { id, slug });
}
export function TelegramStatus() {
  return invoke("telegram_status", {});
}
export function TelegramConnect(token) {
  return invoke("telegram_connect", { token });
}
export function TelegramFindChats() {
  return invoke("telegram_find_chats", {});
}
export function TelegramTest(key) {
  return invoke("telegram_test", { key: key ?? null });
}
export function TelegramRemoveChat(key) {
  return invoke("telegram_remove_chat", { key });
}
export function TelegramDisconnect() {
  return invoke("telegram_disconnect", {});
}
export function ClearOpenAIKey() {
  return invoke("clear_openai_key", {});
}
export function OpenAIVoices() {
  return invoke("openai_voices", {});
}
export function SpeechModels() {
  return invoke("speech_models");
}
export function SpeechVoices(model) {
  return invoke("speech_voices", { model });
}
export function SpeechSample(model, voice) {
  return invoke("speech_sample", { model, voice });
}
export function SpeechSpeak(text, reading) {
  return invoke("speech_speak", { text, reading });
}
export function SpeechStop(reading) {
  return invoke("speech_stop", { reading });
}
export function AudioOutputLatency() {
  return invoke("audio_output_latency", {});
}
export function StartWithout(name, profile, services, leftOut) {
  return invoke("start_without", { name, profile, services, leftOut });
}
export function SetTellWhen(projectName, terminalId, on) {
  return invoke("set_tell_when", { projectName, terminalId, on });
}
export function TellWhenWaiting(terminalId) {
  return invoke("tell_when_waiting", { terminalId });
}
export function StartTTS(text, reading) {
  return invoke("start_tts", { text, reading });
}
export function StartWatchingProject(path, owner) {
  return invoke("start_watching_project", { path, owner });
}
export function StopAll() {
  return invoke("stop_all");
}
export function StopLogStreaming(projectName, viewer) {
  return invoke("stop_log_streaming", { projectName, viewer });
}
export function WatchServiceLogs(projectName, viewer) {
  return invoke("watch_service_logs", { projectName, viewer });
}
export function UnwatchServiceLogs(projectName, viewer) {
  return invoke("unwatch_service_logs", { projectName, viewer });
}
export function StopProject(name) {
  return invoke("stop_project", { name });
}
export function StopService(projectName, paneIndex) {
  return invoke("stop_service", { projectName, paneIndex });
}
export function StopTerminal(id) {
  return invoke("stop_terminal", { id });
}
export function StopTTS() {
  return invoke("stop_tts");
}
export function StopWatchingProject(path, owner) {
  return invoke("stop_watching_project", { path, owner });
}
export function StopProjectService(name, serviceName) {
  return invoke("stop_project_service", { name, serviceName });
}
export function ToggleProjectService(name, serviceName) {
  return invoke("toggle_project_service", { name, serviceName });
}
export function TalkPlan(text, projects, agents, can, genId = "", focus = null, current = null) {
  return invoke("talk_plan", { text, projects, agents, can, genId, focus, current });
}
export function TransformText(projectName, cwd, cli, model, effort, fast, instruction, text, genId = "") {
  return invoke("transform_text", { projectName, cwd, cli, model, effort, fast, instruction, text, genId });
}
export function TrashProject(name) {
  return invoke("trash_project", { name });
}
export function UninstallApp(removeData) {
  return invoke("uninstall_app", { removeData });
}
export function UninstallKokoro() {
  return invoke("uninstall_kokoro");
}
export function UninstallPhonon() {
  return invoke("uninstall_phonon");
}
export function UploadAndQuoteForTerminal(terminalID, localPaths) {
  return invoke("upload_and_quote_for_terminal", { terminalId: terminalID, localPaths });
}
export function UploadClipboardImageForTerminal(terminalID, b64Data, mimeType) {
  return invoke("upload_clipboard_image_for_terminal", { terminalId: terminalID, b64Data, mimeType });
}
export function UploadFileForTerminal(terminalID, b64Data, mimeType, name) {
  return invoke("upload_file_for_terminal", { terminalId: terminalID, b64Data, mimeType, name });
}
export function VaultExportKey(passphrase) {
  return invoke("vault_export_key", { passphrase });
}
export function VaultPickBackup() {
  return invoke("vault_pick_backup");
}
export function VaultImportKey(path, passphrase) {
  return invoke("vault_import_key", { path, passphrase });
}
export function VaultBackedUpAt() {
  return invoke("vault_backed_up_at");
}
export function WriteFile(absPath, content) {
  return invoke("write_file", { absPath, content });
}
export function WriteFileIfUnchanged(absPath, expectedContent, content) {
  return invoke("write_file_if_unchanged", { absPath, expectedContent, content });
}
export function WriteMemorySession(project, name, content, baseline) {
  return invoke("write_memory_session", { project, name, content, baseline });
}
export function WriteTerminal(id, data, again, copy) {
  return invoke("write_terminal", { id, data, again, copy });
}

// In-pane browser (Tauri multiwebview). The browser is a native child webview
// positioned over the BrowserPane's placeholder; these drive it.
export function OpenBrowser(id, url, x, y, width, height) {
  return invoke("open_browser", { id, url, x, y, width, height });
}
export function SetBrowserBounds(id, x, y, width, height) {
  return invoke("set_browser_bounds", { id, x, y, width, height });
}
export function NavigateBrowser(id, url) {
  return invoke("navigate_browser", { id, url });
}
export function BrowserBack(id) {
  return invoke("browser_back", { id });
}
export function BrowserForward(id) {
  return invoke("browser_forward", { id });
}
export function BrowserReload(id, fresh) {
  return invoke("browser_reload", { id, fresh });
}
export function ClearSiteData(id) {
  return invoke("clear_site_data", { id });
}
export function StopBrowser(id) {
  return invoke("stop_browser", { id });
}
export function InspectBrowser(id) {
  return invoke("inspect_browser", { id });
}
export function LocalServerDown(url, tunnelled) {
  return invoke("local_server_down", { url, tunnelled });
}
export function PickInBrowser(id, agent) {
  return invoke("pick_in_browser", { id, agent });
}
export function NameBrowserPick(id, agent) {
  return invoke("name_browser_pick", { id, agent });
}
export function StepBrowserPick(id, out) {
  return invoke("step_browser_pick", { id, out });
}
export function SendBrowserPick(id) {
  return invoke("send_browser_pick", { id });
}
export function FindInBrowser(id, query, step, stay) {
  return invoke("find_in_browser", { id, query, step, stay });
}
export function SetBrowserZoom(id, zoom) {
  return invoke("set_browser_zoom", { id, zoom });
}
export function CancelBrowserPick(id) {
  return invoke("cancel_browser_pick", { id });
}
export function PageErrors(id) {
  return invoke("page_errors", { id });
}
export function FramedPageErrors(id, report) {
  return invoke("framed_page_errors", { id, report });
}
export function ForgetPageErrors(id) {
  return invoke("forget_page_errors", { id });
}
export function ClearPageErrors(id) {
  return invoke("clear_page_errors", { id });
}
export function TakeOpenLink() {
  return invoke("take_open_link");
}
export function HideBrowser(id) {
  return invoke("hide_browser", { id });
}
export function CutPages(cut) {
  return invoke("cut_pages", { cut });
}
export function CanCutPages() {
  return invoke("can_cut_pages");
}
export function PageStill(id) {
  return invoke("page_still", { id });
}
export function KeepBrowsers(ids) {
  return invoke("keep_browsers", { ids });
}
export function CloseBrowser(id) {
  return invoke("close_browser", { id });
}
export function CopyClaudeSessionForFork(sourceProject, destProject, sessionId, account, at, forkId) {
  return invoke("copy_claude_session_for_fork", { sourceProject, destProject, sessionId, account, at, forkId });
}
export function SetBrowserTheme(id, dark) {
  return invoke("set_browser_theme", { id, dark });
}
export function VoiceToTextAvailable() {
  return invoke("voice_to_text_available");
}
export function VoiceToTextToggle() {
  return invoke("voice_to_text_toggle");
}
export function VoiceToTextStart(projects, here) {
  return invoke("voice_to_text_start", { projects, here });
}
export function VoiceToTextStop() {
  return invoke("voice_to_text_stop");
}
export function VoiceToTextCancel() {
  return invoke("voice_to_text_cancel");
}
export function VoiceToTextMicrophoneAllowed() {
  return invoke("voice_to_text_microphone_allowed");
}
export function VoiceToTextOpen(place) {
  return invoke("voice_to_text_open", { place });
}

// Connect Macs — peer control. Host role manages who may drive this Mac; client
// role manages the Macs this one drives. See src/peer/route.ts for routing.
export function PeerState() {
  return invoke("peer_state");
}
export function PeerHostSetConfig(enabled, port, lan) {
  return invoke("peer_host_set_config", { enabled, port, lan });
}
export function PeerHostStartPairing() {
  return invoke("peer_host_start_pairing");
}
export function PeerHostCancelPairing() {
  return invoke("peer_host_cancel_pairing");
}
export function PeerHostSetAgentFiles(id, files, scope, run) {
  return invoke("peer_host_set_agent_files", { id, files, scope, run });
}
export function PeerAgentFilesSet(slug, files, scope, run) {
  return invoke("peer_agent_files_set", { slug, files, scope, run });
}
export function PeerAgentRequests() {
  return invoke("peer_agent_requests");
}
export function PeerAgentMissed() {
  return invoke("peer_agent_missed");
}
export function PeerAgentMissedClose(id) {
  return invoke("peer_agent_missed_close", { id });
}
export function AgentMentionComputers() {
  return invoke("agent_mention_computers");
}
export function WorkSharing(project) {
  return invoke("work_sharing", { project });
}
export function SetWorkSharing(project, id, on) {
  return invoke("set_work_sharing", { project, id, on });
}
export function WorkSharingUse(project, id) {
  return invoke("work_sharing_use", { project, id });
}
export function SetWorkSparing(project, on) {
  return invoke("set_work_sparing", { project, on });
}
export function StopWork(project, ids) {
  return invoke("stop_work", { project, ids });
}
export function WorkHistory(project, period) {
  return invoke("work_history", { project, period });
}
export function WorkOutput(project, id) {
  return invoke("work_output", { project, id });
}
export function PeerAgentAnswer(id, decision) {
  return invoke("peer_agent_answer", { id, decision });
}
export function GenerateRequests() {
  return invoke("generate_requests");
}
export function GenerateAnswer(id, decision, prompt, key) {
  return invoke("generate_answer", { id, decision, prompt: prompt ?? null, key: key ?? null });
}
export function SignInRequests() {
  return invoke("signin_requests");
}
export function SignInAnswer(id, decision, options = {}) {
  const { always = null, code = null, login = null, password = null } = options;
  return invoke("signin_answer", { id, decision, always, code, login, password });
}
export function SignInMyChrome(id) {
  return invoke("signin_my_chrome", { id });
}
export function SignInOffers() {
  return invoke("signin_offers");
}
export function SignInMissed() {
  return invoke("signin_missed");
}
export function SignInMissedClose(id) {
  return invoke("signin_missed_close", { id });
}
export function SignInSave(id, save) {
  return invoke("signin_save", { id, ...save });
}
export function SignInDismiss(id) {
  return invoke("signin_dismiss", { id });
}
export function SitesPage(project) {
  return invoke("sites_page", { project });
}
export function SitesCheck(project) {
  return invoke("sites_check", { project });
}
export function SiteSignIn(project, site) {
  return invoke("site_sign_in", { project, site });
}
export function SiteSignedIn(project, site, done) {
  return invoke("site_signed_in", { project, site, done });
}
export function SiteSignOut(project, site) {
  return invoke("site_sign_out", { project, site });
}
export function SiteRemove(project, site) {
  return invoke("site_remove", { project, site });
}
export function SiteAskAgain(project, site) {
  return invoke("site_ask_again", { project, site });
}
export function LoginCheck(site, key) {
  return invoke("login_check", { site, key });
}
export function LoginCode(key) {
  return invoke("login_code", { key });
}
export function LoginVaultItems(project) {
  return invoke("login_vault_items", { project });
}
export function LoginVaultItem(project, item, vault) {
  return invoke("login_vault_item", { project, item, vault });
}
export function LoginAdd(project, login) {
  return invoke("login_add", { project, login });
}
export function LoginEdit(project, id, login) {
  return invoke("login_edit", { project, id, login });
}
export function LoginRemove(project, id) {
  return invoke("login_remove", { project, id });
}
export function AgentBrowserAct(project, action, mode, url) {
  return invoke("agent_browser_act", { project, action, mode: mode ?? null, url: url ?? null });
}
export function SignInsStopEverything() {
  return invoke("signins_stop_everything");
}
export function ChromePasswordSettings() {
  return invoke("chrome_password_settings");
}
export function ChromeImportPick(project) {
  return invoke("chrome_import_pick", { project });
}
export function ChromeImportSave(project, token, picks, rule, deleteFile) {
  return invoke("chrome_import_save", { project, token, picks, rule, deleteFile });
}
export function GenerateKeyStatus() {
  return invoke("generate_key_status");
}
export function SetGenerateKey(provider, key) {
  return invoke("set_generate_key", { provider, key });
}
export function ClearGenerateKey(provider) {
  return invoke("clear_generate_key", { provider });
}
export function GenerateOptions() {
  return invoke("generate_options");
}
export function GenerateUsage() {
  return invoke("generate_usage");
}
export function GeneratedFileRecord(path) {
  return invoke("generated_file_record", { path });
}
// `machine` routes the call: "" for this machine, a peer marker for a paired one.
export function GalleryMedia(machine) {
  return invoke("gallery_media", { machine });
}
// `machine` as for GalleryMedia.
export function VideosMaking(machine) {
  return invoke("videos_making", { machine });
}
export function GalleryTrash(path) {
  return invoke("gallery_trash", { path });
}
export function NoteVideoRequest(project, agent, prompt) {
  return invoke("note_video_request", { project, agent, prompt });
}
export function GenerateAllowedProjects() {
  return invoke("generate_allowed_projects");
}
export function GenerateForgetProjects() {
  return invoke("generate_forget_projects");
}
export function PeerHostRevokeDevice(id) {
  return invoke("peer_host_revoke_device", { id });
}
export function PeerHostRespondPairing(id, accept, reciprocal) {
  return invoke("peer_host_respond_pairing", { id, accept, reciprocal });
}
export function PeerPairRequest(hosts, port) {
  return invoke("peer_pair_request", { hosts, port });
}
export function PeerPairCancel() {
  return invoke("peer_pair_cancel");
}
export function PeerDiscoveryStart() {
  return invoke("peer_discovery_start");
}
export function PeerDiscoveryStop() {
  return invoke("peer_discovery_stop");
}
export function LocalNetworkBlocked() {
  return invoke("local_network_blocked");
}
export function OpenLocalNetworkSettings() {
  return invoke("open_local_network_settings");
}
export function PeerDispatchReply(reqId, ok, value) {
  return invoke("peer_dispatch_reply", { reqId, ok, value });
}
export function PeerAdd(hosts, port, code, alias, fp, opensThis) {
  return invoke("peer_add", { hosts, port, code, alias, fp, opensThis });
}
export function PeerAddSshHost(target, alias, install, answers, setupId) {
  return invoke("peer_add_ssh_host", { target, alias, install, answers, setupId });
}
export function PeerUpdateHost(slug, sudoPassword) {
  return invoke("peer_update_host", { slug, sudoPassword });
}
export function PeerUpdateMac(slug) {
  return invoke("peer_update_mac", { slug });
}
export function PeerCancelMacUpdate(slug) {
  return invoke("peer_cancel_mac_update", { slug });
}
export function PeerMacUpdateImpact(slug) {
  return invoke("peer_mac_update_impact", { slug });
}
export function PeerScheduleMacUpdate(slug) {
  return invoke("peer_schedule_mac_update", { slug });
}
export function PeerUnscheduleMacUpdate(slug) {
  return invoke("peer_unschedule_mac_update", { slug });
}
export function PeerSettingsGet(slug) {
  return invoke("peer_settings_get", { slug });
}
export function PeerSettingsSet(slug, patch) {
  return invoke("peer_settings_set", { slug, patch });
}
export function PeerPortForward(slug, port) {
  return invoke("peer_port_forward", { slug, port });
}
export function PeerUninstallHost(slug, purgeData, sudoPassword) {
  return invoke("peer_uninstall_host", { slug, purgeData, sudoPassword });
}
export function PeerRemove(slug) {
  return invoke("peer_remove", { slug });
}
export function TakePeerRemovals() {
  return invoke("take_peer_removals");
}
export function PeerSetEnabled(slug, enabled) {
  return invoke("peer_set_enabled", { slug, enabled });
}
export function PeerSetAlias(slug, alias) {
  return invoke("peer_set_alias", { slug, alias });
}
export function PeerCheckSshAddress(slug, target, answers) {
  return invoke("peer_check_ssh_address", { slug, target, answers });
}
export function PeerSetSshAddress(slug, target) {
  return invoke("peer_set_ssh_address", { slug, target });
}
export function PeerReconnect(slug) {
  return invoke("peer_reconnect", { slug });
}
export function PeerWake(slug) {
  return invoke("peer_wake", { slug });
}
export function PeerSetAutoSync(slug, enabled) {
  return invoke("peer_set_auto_sync", { slug, enabled });
}
export function PeerInvoke(slug, cmd, args) {
  return invoke("peer_invoke", { slug, cmd, args });
}
export function PeerPutFile(slug, root, rel, path, replace, token) {
  return invoke("peer_put_file", { slug, root, rel, path, replace, token });
}
export function PeerUploadFile(slug, terminalId, path, token) {
  return invoke("peer_upload_file", { slug, terminalId, path, token });
}
export function PeerSyncStatus(slug) {
  return invoke("peer_sync_status", { slug });
}
export function PeerSyncRun(slug, leftOut) {
  return invoke("peer_sync_run", { slug, leftOut });
}
export function PeerRemotePair(slug) {
  return invoke("peer_remote_pair", { slug });
}
export function PeerTermAttach(prefixedId, resume) {
  return invoke("peer_term_attach", { id: prefixedId, resume });
}
export function PeerTermDetach(prefixedId) {
  return invoke("peer_term_detach", { id: prefixedId });
}

// Tab sharing — one terminal opened to another person's lpm. The host role
// shares and lets guests in; the guest role joins with an invite.
export function PeerShares() {
  return invoke("peer_shares");
}
// An lpm://join link (lpm.cx's join page) that opened or reached the app.
export function TakeShareJoinLink() {
  return invoke("take_share_join_link");
}
export function PeerShareStart(terminalId, project, label) {
  return invoke("peer_share_start", { terminalId, project, label });
}
export function PeerShareStop(id) {
  return invoke("peer_share_stop", { id });
}
export function PeerShareSetCanType(id, canType) {
  return invoke("peer_share_set_can_type", { id, canType });
}
export function PeerShareRemoveGuest(id, guest) {
  return invoke("peer_share_remove_guest", { id, guest });
}
export function PeerShareSetGuestCanType(id, guest, canType) {
  return invoke("peer_share_set_guest_can_type", { id, guest, canType });
}
export function PeerShareTakeKeyboards(id) {
  return invoke("peer_share_take_keyboards", { id });
}
export function PeerShareDeclineAsk(id, guest) {
  return invoke("peer_share_decline_ask", { id, guest });
}
export function PeerShareQr(link) {
  return invoke("peer_share_qr", { link });
}
export function PeerShareRespond(request, allow, canType) {
  return invoke("peer_share_respond", { request, allow, canType });
}
export function PeerShareJoin(hosts, port, secret, fp) {
  return invoke("peer_share_join", { hosts, port, secret, fp });
}
export function PeerShareJoinCancel() {
  return invoke("peer_share_join_cancel");
}
export function PeerShareAskType(slug) {
  return invoke("peer_share_ask_type", { slug });
}
export function PeerJoinedShares() {
  return invoke("peer_joined_shares");
}
export function PeerShareLeave(slug) {
  return invoke("peer_share_leave", { slug });
}
export function SyncProjectStart(slug, sourceRoot, remoteName) {
  return invoke("sync_project_start", { slug, sourceRoot, remoteName });
}
export function SyncProjectCancel(id) {
  return invoke("sync_project_cancel", { id });
}
export function HandoffSend(projectName, terminalId, sessionId, slug, targetRoot, byMemory) {
  return invoke("handoff_send", { projectName, terminalId, sessionId, slug, targetRoot, byMemory });
}
export function HandoffTake(projectName, terminalId, sessionId, slug, sourceRoot, byMemory) {
  return invoke("handoff_take", { projectName, terminalId, sessionId, slug, sourceRoot, byMemory });
}
export function IgnoredSyncList(project, targets, dir) {
  return invoke("ignored_sync_list", { project, targets, dir });
}
export function IgnoredSyncStart(id, project, slug, remoteRoot, direction, paths) {
  return invoke("ignored_sync_start", { id, project, slug, remoteRoot, direction, paths });
}
export function IgnoredSyncCancel(id) {
  return invoke("ignored_sync_cancel", { id });
}
export function IgnoredSyncUndo(project, batches) {
  return invoke("ignored_sync_undo", { project, batches });
}
export function IgnoredSyncSet(id, project, targets, paths, prefer) {
  return invoke("ignored_sync_set", { id, project, targets, paths, prefer });
}
export function IgnoredSyncRead(project, targets, path) {
  return invoke("ignored_sync_read", { project, targets, path });
}
export function IgnoredSyncSaved(project, slug) {
  return invoke("ignored_sync_saved", { project, slug });
}
export function IgnoredSyncSave(project, slug, remoteRoot, paths, keep) {
  return invoke("ignored_sync_save", { project, slug, remoteRoot, paths, keep });
}
export function IgnoredSyncForget(project, slug) {
  return invoke("ignored_sync_forget", { project, slug });
}
export function FollowList() {
  return invoke("follow_list");
}
export function FollowStop(project) {
  return invoke("follow_stop", { project });
}
export function FollowPause(project) {
  return invoke("follow_pause", { project });
}
export function FollowResume(project) {
  return invoke("follow_resume", { project });
}
export function FollowPutBack(project, id, swap) {
  return invoke("follow_put_back", { project, id, swap });
}
export function SetAttentionBadge(count) {
  return invoke("set_attention_badge", { count });
}
