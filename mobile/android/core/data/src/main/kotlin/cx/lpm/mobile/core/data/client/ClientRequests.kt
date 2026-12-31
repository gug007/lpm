package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.PushRegistration
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentLaunch
import cx.lpm.mobile.core.model.AgentSession
import cx.lpm.mobile.core.model.ClaudeAccountChoice
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.HistoryCursor
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.McpServerInput
import cx.lpm.mobile.core.model.SessionAccount
import cx.lpm.mobile.core.model.WakeTarget
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.core.protocol.Wire
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder

// Requests for the projects list, terminals, the composer and the Mac itself. Reliable
// requests queue while the link is down; live traffic (`sendLive`) is dropped instead.

fun LpmClient.requestProjects() = send(Wire.projects())

fun LpmClient.requestSidebar() = send(Wire.sidebar())

fun LpmClient.requestStats(days: Int, machine: String? = null, fresh: Boolean = false) =
    send(Wire.stats(days, machine, fresh))

fun LpmClient.requestLimits() = send(Wire.limits())

fun LpmClient.requestWeeklyRecap(week: String, period: String, fresh: Boolean = false) =
    send(Wire.weeklyRecap(week, period, fresh))

fun LpmClient.requestSpeech(reqId: String, text: String) = send(Wire.ttsSpeak(reqId, text))

fun LpmClient.requestTerminals(project: String) = send(Wire.terminals(project))

fun LpmClient.requestSlash(id: String, project: String) = send(Wire.slash(id, project))

fun LpmClient.uploadBlob(id: String, b64: String, mime: String, name: String?, reqId: String) =
    send(Wire.upload(id, b64, mime, name, reqId))

// Each chunked-upload step is only worth sending on the link it belongs to: a
// reconnect fails the upload. The abort is queued so the Mac frees the partial file.
fun LpmClient.uploadBegin(id: String, name: String, bytes: Long, reqId: String) =
    sendLive(Wire.uploadBegin(id, name, bytes, reqId))

fun LpmClient.uploadChunk(id: String, uploadId: String, offset: Long, b64: String, reqId: String) =
    sendLive(Wire.uploadChunk(id, uploadId, offset, b64, reqId))

fun LpmClient.uploadDone(id: String, uploadId: String, reqId: String) =
    sendLive(Wire.uploadDone(id, uploadId, reqId))

fun LpmClient.uploadAbort(id: String, uploadId: String) = send(Wire.uploadAbort(id, uploadId))

fun LpmClient.requestMentions(project: String) = send(Wire.mentions(project))

fun LpmClient.requestHistory(project: String, q: String) = send(Wire.history(project, q))

fun LpmClient.recordHistory(
    project: String,
    id: String,
    label: String,
    text: String,
    draft: String? = null
) = send(Wire.historyAdd(project, id, label, text, draft))

fun LpmClient.requestStatus(project: String) = send(Wire.status(project))

fun LpmClient.clearStatus(project: String, paneId: String, value: String) =
    send(Wire.clearStatus(project, paneId, value))

fun LpmClient.archiveStatus(project: String, keys: List<String>) =
    send(Wire.archiveStatus(project, keys))

fun LpmClient.markStatusSeen(project: String, keys: List<String>) =
    send(Wire.markStatusSeen(project, keys))

fun LpmClient.markStatusUnread(project: String, keys: List<String>) =
    send(Wire.markStatusUnread(project, keys))

fun LpmClient.finishPaused(project: String, keys: List<String>) =
    send(Wire.finishPaused(project, keys))

fun LpmClient.runAction(
    project: String,
    action: String,
    inputValues: Map<String, String> = emptyMap(),
    confirmed: Boolean = false,
    prompt: String = "",
    account: SessionAccount? = null
) = send(Wire.runAction(project, action, inputValues, confirmed, prompt, account))

fun LpmClient.runActionBackground(
    project: String,
    action: String,
    inputValues: Map<String, String>,
    runId: String
) = send(Wire.runActionBackground(project, action, inputValues, runId))

fun LpmClient.requestActionBgOutput(project: String, runId: String) =
    send(Wire.actionBgOutput(project, runId))

fun LpmClient.cancelActionBackground(runId: String) = send(Wire.cancelActionBackground(runId))

fun LpmClient.requestActionPopup(project: String, action: String, fresh: Boolean) =
    send(Wire.actionPopup(project, action, fresh))

fun LpmClient.requestActionApp(project: String, action: String, fresh: Boolean) =
    send(Wire.actionApp(project, action, fresh))

fun LpmClient.requestBackgroundRuns(project: String) = send(Wire.backgroundRuns(project))

fun LpmClient.newTerminal(
    project: String,
    launch: AgentLaunch = AgentLaunch(),
    typed: String = "",
    install: String = ""
) = send(Wire.newTerminal(project, launch, typed, install))

fun LpmClient.requestAgentOptions() = send(Wire.agentOptions())

fun LpmClient.requestAgentSessions(project: String, search: String, limit: Int) =
    send(Wire.agentSessions(project, search, limit))

fun LpmClient.requestChatSearch(project: String, query: String) =
    send(Wire.chatSearch(project, query))

fun LpmClient.resumeSession(project: String, session: AgentSession) =
    send(Wire.resumeSession(project, session.provider, session.sessionId, session.title))

fun LpmClient.requestListDir(project: String, dir: String) = send(Wire.listDir(project, dir))

fun LpmClient.requestLocatePath(project: String, path: String) =
    send(Wire.locatePath(project, path))

fun LpmClient.closeTerminal(project: String, id: String, whenDone: Boolean = false) =
    send(Wire.closeTerminal(project, id, whenDone))

fun LpmClient.keepTerminal(project: String, id: String) = send(Wire.keepTerminal(project, id))

fun LpmClient.revealTerminal(project: String, id: String) = send(Wire.revealTerminal(project, id))

fun LpmClient.renameTerminal(project: String, id: String, label: String) =
    send(Wire.renameTerminal(project, id, label))

fun LpmClient.pinTerminal(project: String, id: String) = send(Wire.pinTerminal(project, id))

fun LpmClient.restartTerminal(project: String, id: String) = send(Wire.restartTerminal(project, id))

fun LpmClient.restartAgent(project: String, id: String) = send(Wire.restartAgent(project, id))

fun LpmClient.forkTerminal(project: String, id: String, at: String? = null) =
    send(Wire.forkTerminal(project, id, at))

fun LpmClient.moveTerminal(project: String, id: String, to: String) =
    send(Wire.moveTerminal(project, id, to))

fun LpmClient.forkTerminalCopy(project: String, id: String, at: String? = null) =
    send(Wire.forkTerminalCopy(project, id, at))

fun LpmClient.continueInAgent(project: String, id: String, agent: String) =
    send(Wire.continueInAgent(project, id, agent))

fun LpmClient.titleTerminal(project: String, id: String) = send(Wire.titleTerminal(project, id))

fun LpmClient.closeOtherTerminals(project: String, id: String, whenDone: Boolean = false) =
    send(Wire.closeOtherTerminals(project, id, whenDone))

fun LpmClient.switchTerminalAccount(project: String, id: String, account: String) =
    send(Wire.switchTerminalAccount(project, id, account))

fun LpmClient.dismissLimitStop(project: String, id: String) =
    send(Wire.dismissLimitStop(project, id))

fun LpmClient.continueWithModel(project: String, id: String) =
    send(Wire.continueWithModel(project, id))

fun LpmClient.continueAtReset(project: String, id: String, all: Boolean = false) =
    send(Wire.continueAtReset(project, id, all))

fun LpmClient.reorderTerminals(project: String, order: List<String>) =
    send(Wire.reorderTerminals(project, order))

fun LpmClient.duplicateProject(name: String, options: DuplicateOptions, reqId: String) =
    send(Wire.duplicate(name, options, reqId))

fun LpmClient.requestDuplicateDefaults() = send(Wire.duplicateDefaults())

fun LpmClient.removeProject(name: String, keepsBranch: Boolean) =
    send(Wire.remove(name, keepsBranch))

fun LpmClient.removeProjects(names: List<String>) = send(Wire.remove(names))

fun LpmClient.requestMergedCopies(fresh: String?) = send(Wire.mergedCopies(fresh))

fun LpmClient.renameProject(project: String, name: String) = send(Wire.renameProject(project, name))

fun LpmClient.setProjectAbout(project: String, about: String) =
    send(Wire.setProjectAbout(project, about))

/** Give every copy its own ports, [step] apart, or put them back on the original's (null). */
fun LpmClient.setCopyPorts(project: String, step: Int?) = send(Wire.setCopyPorts(project, step))

fun LpmClient.requestCopyScripts(project: String) = send(Wire.copyScripts(project))

fun LpmClient.setCopyScripts(project: String, setup: String, cleanup: String) =
    send(Wire.setCopyScripts(project, setup, cleanup))

fun LpmClient.allowCopyScripts(project: String, setup: String, cleanup: String) =
    send(Wire.allowCopyScripts(project, setup, cleanup))

fun LpmClient.requestLinkIcon(url: String) = send(Wire.linkIcon(url))

fun LpmClient.readFile(project: String, path: String) = send(Wire.readFile(project, path))

/** Set a duplicate's work status; a null `status` clears it. */
fun LpmClient.setWorkStatus(project: String, status: WorkStatusInput?) =
    send(Wire.setWorkStatus(project, status))

/** Set a project's own auto pull choice; a null `value` follows the default. */
fun LpmClient.setAutoPull(project: String, value: Boolean?) = send(Wire.setAutoPull(project, value))

fun LpmClient.requestClaudeAccounts() = send(Wire.claudeAccounts())

/**
 * Set a project's Claude account, first confirming `confirm` as the person's own and
 * letting the organizations' accounts in `allow` take turns.
 */
fun LpmClient.setClaudeAccount(
    project: String,
    choice: ClaudeAccountChoice,
    confirm: List<String>,
    allow: List<String>
) = send(Wire.setClaudeAccount(project, choice, confirm, allow))

fun LpmClient.requestCodexAccounts() = send(Wire.codexAccounts())

/** Set a project's Codex account; "" is the main login, null follows its parent. */
fun LpmClient.setCodexAccount(project: String, account: String?) =
    send(Wire.setCodexAccount(project, account))

fun LpmClient.sidebarCreateFolder(name: String) = send(Wire.sidebarCreateFolder(name))

fun LpmClient.sidebarRenameFolder(id: String, name: String, newName: String) =
    send(Wire.sidebarRenameFolder(id, name, newName))

fun LpmClient.sidebarDeleteFolder(id: String, name: String) =
    send(Wire.sidebarDeleteFolder(id, name))

fun LpmClient.sidebarMoveProject(project: String, folder: String?, folderId: String?) =
    send(Wire.sidebarMoveProject(project, folder, folderId))

fun LpmClient.sidebarPin(project: String, pinned: Boolean) = send(Wire.sidebarPin(project, pinned))

fun LpmClient.fileChunk(
    reqId: String,
    project: String,
    path: String,
    offset: Long,
    length: Long,
    page: String? = null,
    git: JsonObject? = null
) = send(Wire.fileChunk(reqId, project, path, offset, length, page, git))

/** Register (or refresh) this phone's push identity with the Mac. */
fun LpmClient.sendPushToken(p: PushRegistration) = send(
    Wire.pushToken(
        platform = p.platform,
        token = p.token,
        env = null,
        key = p.key,
        notifyWaiting = p.waiting,
        notifyDone = p.done,
        notifyError = p.error,
        notifyAutomationStarted = p.automationStarted,
        notifyAutomationDone = p.automationDone,
        notifyAutomationError = p.automationError,
        notifyWeeklyRecap = p.weeklyRecap,
        notifyCi = p.ci,
        notifyDisk = p.disk,
        notifyProjects = p.projects
    )
)

fun LpmClient.requestLimitReminders() = send(Wire.limitReminders())

fun LpmClient.requestReadUsage(account: String) = send(Wire.readUsage(account))

fun LpmClient.requestGenerateRequests() = send(Wire.generateRequests())

fun LpmClient.answerGenerate(id: String, decision: String, prompt: String?, key: String?) =
    send(Wire.answerGenerate(id, decision, prompt, key))

fun LpmClient.requestSignInRequests() = send(Wire.signinRequests())

fun LpmClient.answerSignIn(
    id: String,
    decision: String,
    always: Boolean = false,
    code: String? = null,
    login: String? = null,
    password: String? = null
) = send(Wire.answerSignin(id, decision, always, code, login, password))

fun LpmClient.stopSignins() = send(Wire.stopSignins())

fun LpmClient.setLimitReminder(limit: String, window: String, resetsAt: Long, name: String) =
    send(Wire.setLimitReminder(limit, window, resetsAt, name))

fun LpmClient.clearLimitReminder(limit: String, window: String) =
    send(Wire.clearLimitReminder(limit, window))

fun LpmClient.requestWake(targets: List<WakeTarget>, port: Int) = send(Wire.wake(targets, port))

fun LpmClient.sendLiveActivity(on: Boolean) = send(Wire.liveActivity(on))

/** A notification's answer; live only, so a dead link times out rather than resending it. */
fun LpmClient.answerAgent(a: AgentAnswer, reqId: String) {
    latestAnswers[a.terminalId] = reqId
    sendLive(
        Wire.answerAgent(
            a.project,
            a.terminalId,
            a.key,
            a.ts,
            a.action.wire,
            a.text,
            reqId,
            a.dialog,
            a.option
        )
    )
}

/** What's on the agent's screen now; live only, as whoever shows it asks again once linked. */
fun LpmClient.requestAgentDialog(project: String, terminalId: String, start: Boolean = false) =
    sendLive(Wire.agentDialog(project, terminalId, start))

/** Whether another answer was given in [terminal] after the one sent as [reqId]. */
internal fun LpmClient.answeredSince(reqId: String, terminal: String): Boolean =
    latestAnswers[terminal]?.let { it != reqId } ?: false

private fun LpmClient.sendAnswer(read: AgentDialogRead, text: String, reqId: String) {
    latestAnswers[read.terminalId] = reqId
    send(text, reqId)
}

fun LpmClient.pickAgentDialog(read: AgentDialogRead, option: String, reqId: String) =
    sendAnswer(read, Wire.pickAgentDialog(read, option, reqId), reqId)

fun LpmClient.actOnAgentDialog(read: AgentDialogRead, form: AgentFormAction, reqId: String) =
    sendAnswer(read, Wire.actOnAgentDialog(read, form, reqId), reqId)

fun LpmClient.actOnMcpForm(read: AgentDialogRead, action: McpFormAction, reqId: String) =
    sendAnswer(read, Wire.actOnMcpForm(read, action, reqId), reqId)

fun LpmClient.writeAgentDialog(
    read: AgentDialogRead,
    option: String,
    text: String,
    approve: Boolean,
    reqId: String
) = sendAnswer(read, Wire.writeAgentDialog(read, option, text, approve, reqId), reqId)

fun LpmClient.rewindAgent(
    project: String,
    terminalId: String,
    plan: ConversationRewind.Plan,
    code: Boolean,
    reqId: String,
    stop: Boolean = false
) = send(
    Wire.rewindAgent(
        project,
        terminalId,
        plan.item,
        plan.prompt,
        plan.skip,
        code,
        reqId,
        stop,
        plan.checkpoint,
        plan.paths,
        plan.files?.whole ?: true
    )
)

fun LpmClient.setAgentMode(project: String, terminalId: String, mode: String, reqId: String) =
    send(Wire.setAgentMode(project, terminalId, mode, reqId))

fun LpmClient.stopAgent(project: String, terminalId: String, prompt: String, reqId: String) =
    send(Wire.stopAgent(project, terminalId, prompt, reqId))

fun LpmClient.undoTurns(terminalId: String, reqId: String) = send(Wire.undoTurns(terminalId, reqId))

fun LpmClient.undoTurnPlan(
    checkpoint: String,
    paths: List<String>,
    reqId: String,
    since: Boolean = false
) = send(Wire.undoTurnPlan(checkpoint, reqId, paths, since))

fun LpmClient.undoTurn(terminalId: String, checkpoint: String, whole: Boolean, reqId: String) =
    send(Wire.undoTurn(terminalId, checkpoint, whole, reqId))

fun LpmClient.undoFilePlan(terminalId: String, checkpoint: String, path: String, reqId: String) =
    send(Wire.undoFilePlan(terminalId, checkpoint, path, reqId))

fun LpmClient.undoFile(terminalId: String, checkpoint: String, path: String, reqId: String) =
    send(Wire.undoFile(terminalId, checkpoint, path, reqId))

fun LpmClient.undoTurnRedo(terminalId: String, undo: String, reqId: String) =
    send(Wire.undoTurnRedo(terminalId, undo, reqId))

fun LpmClient.mcpServers(project: String, reqId: String) = send(Wire.mcpServers(project, reqId))

fun LpmClient.tabShares() = send(Wire.tabShares())

fun LpmClient.shareTab(project: String, id: String, label: String) =
    send(Wire.shareTab(project, id, label))

fun LpmClient.shareEdit(share: String, op: String, fields: JsonObjectBuilder.() -> Unit = {}) =
    send(Wire.shareEdit(share, op, fields))

fun LpmClient.mcpServer(project: String, key: String, reqId: String) =
    send(Wire.mcpServer(project, key, reqId))

fun LpmClient.mcpServerSave(project: String, server: McpServerInput, reqId: String) =
    send(Wire.mcpServerSave(project, server, reqId))

fun LpmClient.mcpServerRemove(
    project: String,
    key: String,
    base: Map<String, String>,
    reqId: String
) = send(Wire.mcpServerRemove(project, key, base, reqId))

fun LpmClient.mcpServerEnabled(
    project: String,
    key: String,
    on: Boolean,
    agent: McpAgent?,
    reqId: String
) = send(Wire.mcpServerEnabled(project, key, on, agent, reqId))

fun LpmClient.agentStatus(project: String, terminalId: String, reqId: String) =
    send(Wire.agentStatus(project, terminalId, reqId))

fun LpmClient.startProject(name: String, profile: String = "") = send(Wire.start(name, profile))

fun LpmClient.checkStart(name: String, profile: String, service: String = "") =
    send(Wire.startCheck(name, profile, service))

fun LpmClient.fixStart(name: String, profile: String, id: String) =
    send(Wire.startFix(name, profile, id))

fun LpmClient.stopProject(name: String) = send(Wire.stop(name))

fun LpmClient.toggleService(name: String, service: String) = send(Wire.toggleService(name, service))

fun LpmClient.requestMachines() = send(Wire.machines())

fun LpmClient.requestMachinePair(slug: String) = send(Wire.machinePair(slug))

fun LpmClient.requestMachineStep(slug: String, step: MachineTrouble.Step) =
    send(Wire.machineStep(slug, step.rawValue))

fun LpmClient.updateCheck(force: Boolean = false) = send(Wire.updateCheck(force))

fun LpmClient.updateInstall() = send(Wire.updateInstall())

fun LpmClient.updateCancel() = send(Wire.updateCancel())

fun LpmClient.updateSchedule() = send(Wire.updateSchedule())

fun LpmClient.updateUnschedule() = send(Wire.updateUnschedule())

fun LpmClient.keepAwake() = send(Wire.keepAwake())

fun LpmClient.keepAwakeSet(mode: MacKeepAwake.Mode, minutes: Int? = null) =
    send(Wire.keepAwakeSet(mode.rawValue, minutes))

fun LpmClient.keepAwakeExtend(minutes: Int) = send(Wire.keepAwakeSet("extend", minutes))

fun LpmClient.disk() = send(Wire.disk())

fun LpmClient.diskClean() = send(Wire.diskClean())

fun LpmClient.power() = send(Wire.power())

fun LpmClient.lockScreen() = send(Wire.lockScreen())

fun LpmClient.sleepNow() = send(Wire.sleepNow())

fun LpmClient.sleepWhenIdle(on: Boolean) = send(Wire.sleepWhenIdle(on))

fun LpmClient.launchLpm() = send(Wire.launchLpm())

fun LpmClient.claim(id: String) = send(Wire.claim(id))

fun LpmClient.sendInput(id: String, data: String) = sendLive(Wire.input(id, data))

fun LpmClient.sendEnter(id: String, again: Boolean) = sendLive(Wire.enter(id, again))

fun LpmClient.resize(id: String, cols: Int, rows: Int) = sendLive(Wire.resize(id, cols, rows))

// Composer parity.

fun LpmClient.requestComposerActions() = send(Wire.composerActions())

// Keystroke-frequency, so fire-and-forget: the seed reconciles the draft after a
// reconnect, and a dropped frame is superseded by the next edit.
fun LpmClient.sendComposerDraft(id: String, text: String) = sendLive(Wire.composerDraft(id, text))

fun LpmClient.runTransform(
    reqId: String,
    project: String,
    instruction: String,
    text: String,
    variants: Int
) = send(Wire.transform(reqId, project, instruction, text, variants))

fun LpmClient.requestServices(project: String) = send(Wire.services(project))

fun LpmClient.requestServiceLogs(project: String, paneIndex: Int, lines: Int) =
    send(Wire.serviceLogs(project, paneIndex, lines))

/** Live like a terminal `sub`: the Mac forgets watches, and the sheet re-watches on ready. */
fun LpmClient.setServiceLogsWatch(project: String, paneIndex: Int, watch: Boolean) =
    sendLive(Wire.serviceLogsWatch(project, paneIndex, watch))

fun LpmClient.requestHistoryQuery(
    project: String?,
    search: String?,
    favoritesOnly: Boolean,
    folder: String?,
    before: HistoryCursor?
) = send(Wire.historyQuery(project, search, favoritesOnly, folder, before))

fun LpmClient.historySaveDraft(
    message: String,
    project: String?,
    id: String?,
    label: String?,
    images: Map<String, String>?,
    draft: String? = null
) = send(Wire.historySaveDraft(message, project, id, label, images, draft))

fun LpmClient.historyToggleFavorite(id: String, scope: String) =
    send(Wire.historyToggleFavorite(id, scope))

fun LpmClient.historySetFolder(id: String, folder: String?, scope: String) =
    send(Wire.historySetFolder(id, folder, scope))

fun LpmClient.historyDelete(id: String, scope: String) = send(Wire.historyDelete(id, scope))

fun LpmClient.historyRestore(message: JsonObject) = send(Wire.historyRestore(message))

fun LpmClient.requestHistoryFolders() = send(Wire.historyFolders())

fun LpmClient.historyCreateFolder(name: String) = send(Wire.historyCreateFolder(name))

fun LpmClient.historyRenameFolder(id: String, name: String) =
    send(Wire.historyRenameFolder(id, name))

fun LpmClient.historyDeleteFolder(id: String?, name: String?) =
    send(Wire.historyDeleteFolder(id, name))
