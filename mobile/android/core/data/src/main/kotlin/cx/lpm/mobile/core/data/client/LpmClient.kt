package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.protocol.Inbound
import cx.lpm.mobile.core.protocol.Wire
import java.time.Instant
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A single WebSocket connection to a paired Mac. Owns connect/auth/reconnect and
 * demultiplexes inbound frames to per-terminal streams and control state (frame
 * handling in LpmClientInbound.kt, the Demo Mode path in LpmClientDemo.kt).
 *
 * Android stops the app's network seconds to minutes after backgrounding, so
 * [connect] is idempotent and safe to call again on foreground; each connect
 * re-authenticates and re-subscribes, and the server's `seed` frame restores the
 * current screen. Everything here runs on the main thread; callbacks too.
 */
class LpmClient internal constructor(
    endpoint: Endpoint,
    credential: Credential?,
    deviceName: String,
    internal val env: ClientEnvironment,
    private val trust: PinningTrustManager,
    internal val demoServer: DemoServer?,
    // The machine the Mac carries this connection to, for one opened through it.
    relaySlug: String?
) : LpmClientCallbacks() {
    sealed interface State {
        data object Idle : State

        data object Connecting : State

        data object Ready : State

        data class Failed(val message: String) : State
    }

    data class Endpoint(val host: String, val port: Int)

    data class Credential(val deviceId: String, val token: String)

    private var endpoint = endpoint
    internal var credential = credential
    internal val handshake = Handshake(deviceName, relaySlug, env.phoneId)
    private var pairGuard: Job? = null
    internal var socket: Socket? = null
    internal val streams = TerminalStreams { sendLive(it) }
    internal val watchedProjects = linkedSetOf<String>()

    var state: State = State.Idle
        private set

    /** The last frame or heartbeat reply from the Mac. */
    var lastHeard: Instant? = null
        internal set

    /** What the Mac said it answers in its `paired`/`ready` frame. */
    var hostFeatures: Set<String> = emptySet()
        internal set

    internal val pendingSends = PendingSends { onSendQueueFull?.invoke() }

    /** The latest answer given in each terminal, by its request. */
    internal val latestAnswers = HashMap<String, String>()

    // `wantConnected` is true between connect() and disconnect() and gates every
    // retry, so an intentional teardown never resurrects the socket.
    internal var wantConnected = false
    private val backoff = Backoff(env.scope, env.random)
    private var connectWatchdog: Job? = null
    internal val heartbeat = Heartbeat(
        scope = env.scope,
        clock = env.clock,
        current = { socket },
        fail = { error -> transientFailure(error) },
        alive = { noteStillThere() },
        latency = { ms -> onLatency?.invoke(ms) }
    )

    /**
     * A round trip to the Mac took this many milliseconds: `auth` to `ready` as a link
     * opens, then each heartbeat ping.
     */
    var onLatency: ((Int) -> Unit)? = null

    // When `auth` or `relay` went out, so `ready` can time the first round trip.
    internal var authSentAt: Instant? = null

    // What the most recent transport failure looked like, reported once retries
    // stop being patient.
    private var failureHint = OFFLINE_HINT

    // Through Built-in Tailscale's loopback bridge an unreachable Mac surfaces as a
    // failed TLS handshake, not as an unreachable host.
    private var dialedThroughTailnet = false

    /** The cause chain of the last transport failure (e.g. "SSLHandshakeException/…"). */
    var lastTransportErrorChain: String? = null
        private set

    internal var farewellPending = false

    // The auth/pair frame for this attempt, sent once the socket reports open: a
    // send during a slow TLS handshake can fail and kill a connection about to work.
    internal var pendingHandshakeFrame: String? = null
    internal var signedInAway = false

    /** This device's id once paired/authenticated, for comparing control owners. */
    val deviceId: String? get() = credential?.deviceId

    /** The leaf-cert fingerprint of this connection's handshake, to pin after auth. */
    val observedFingerprint: String? get() = trust.observed

    internal fun adoptObservedPin() = trust.adoptObservedPin()

    /** The address this client dials. */
    val host: String get() = endpoint.host

    /** A [verifyNow] probe is still out: the link may already be dead. */
    val isVerifying: Boolean get() = heartbeat.isProbing

    /**
     * Whether the app is on screen. The Mac skips agent notifications for a phone
     * with a live link, so tell it when this one is away.
     */
    var inForeground: Boolean = true
        set(value) {
            val changed = value != field
            field = value
            if (changed) sendLive(Wire.presence(value))
        }

    init {
        trust.onMismatch = { pairing -> notePinMismatch(pairing) }
        demoServer?.deliver = { text -> injectInbound(text) }
    }

    /** Feed a server frame into the normal inbound path (Demo Mode). */
    fun injectInbound(text: String) {
        val frame = Inbound.parse(text)
        post {
            // Like frames from a torn-down socket, nothing reaches a disconnected link.
            if (demoServer != null && !wantConnected) return@post
            frame?.let(::dispatch)
        }
    }

    /**
     * A certificate pin check failed during the TLS handshake: a terminal failure
     * (no silent retry onto a possibly-impersonated Mac).
     */
    private fun notePinMismatch(pairing: Boolean) {
        post { fatal(if (pairing) PAIR_MISMATCH_ERROR else IDENTITY_CHANGED_ERROR) }
    }

    /** Connect (or reconnect) a paired session: resets backoff, starts fresh. */
    fun connect() {
        if (demoServer != null) return connectDemo()
        wantConnected = true
        cancelReconnect()
        startAttempt()
    }

    /** Consume a one-time pairing code; `replaces` names a record the Mac retires. */
    fun pair(host: String, port: Int, code: String, replaces: String? = null) {
        endpoint = Endpoint(host, port)
        handshake.pairWithCode(code, replaces)
        connect()
    }

    /** Approve-on-Mac pairing: send a `pairRequest` and wait for the user's Allow. */
    fun pairRequest(host: String, port: Int, replaces: String? = null) {
        endpoint = Endpoint(host, port)
        handshake.requestApproval(replaces)
        connect()
    }

    /** Force an immediate attempt (the "Retry" button), skipping any backoff. */
    fun retryNow() {
        cancelReconnect()
        wantConnected = true
        startAttempt()
    }

    /** Dial another saved address of the same Mac, keeping every subscription. */
    fun move(host: String) {
        endpoint = Endpoint(host, endpoint.port)
        retryNow()
    }

    /**
     * Foreground probe: `Ready` after the app was backgrounded is often stale, so
     * ping now with a short deadline and hand a failure to the reconnect loop.
     */
    fun verifyNow() {
        if (demoServer != null || state != State.Ready) return
        heartbeat.probe()
    }

    fun disconnect() {
        wantConnected = false
        handshake.endApproval()
        cancelPairGuard()
        cancelReconnect()
        teardownSocket()
        pendingSends.clear()
        set(State.Idle)
    }

    /** Retire a throwaway client (e.g. a per-Mac push registration) for good. */
    fun shutdown() = disconnect()

    private fun startAttempt() {
        // An address that can't form a URL fails like any unreachable candidate, so
        // the session's repick tries the others; during approve-on-Mac pairing there
        // are no others, so name it for what it is.
        val (dialHost, dialPort) = env.tailnet.route(endpoint.host, endpoint.port)
        val url = WssUrl.make(dialHost, dialPort)
        if (url == null) {
            if (handshake.approving) return failPair(BAD_ADDRESS_REASON)
            return transientFailure()
        }
        dialedThroughTailnet = dialHost != endpoint.host && dialHost == "127.0.0.1"
        teardownSocket()
        set(State.Connecting)
        signedInAway = !inForeground
        pendingHandshakeFrame =
            handshake.frame(credential, signedInAway) ?: return fatal(NO_CREDENTIAL_ERROR)
        socket = env.transport.open(url, trust, SocketEvents(this))
        if (handshake.approving) armPairGuard() else startWatchdog()
    }

    // Bound an approve-on-Mac pairing so a silent Mac can't hang the UI.
    private fun armPairGuard() {
        pairGuard?.cancel()
        pairGuard = after(PAIR_GUARD_MS) {
            if (handshake.approving) failPair("timeout")
        }
    }

    internal fun cancelPairGuard() {
        pairGuard?.cancel()
        pairGuard = null
    }

    internal fun failPair(reason: String, message: String? = null) {
        handshake.endApproval()
        cancelPairGuard()
        wantConnected = false
        cancelReconnect()
        teardownSocket()
        pendingSends.clear()
        set(State.Idle)
        onPairDenied?.invoke(reason, message)
    }

    internal fun onConnected() {
        backoff.reset()
        failureHint = OFFLINE_HINT
        connectWatchdog?.cancel()
        connectWatchdog = null
        if (demoServer == null) heartbeat.start()
    }

    /**
     * A retryable failure: tear down and back off (unless intentionally
     * disconnected), keeping the error's shape for the eventual offline message.
     */
    internal fun transientFailure(error: Throwable? = null) {
        failureHint = if (dialedThroughTailnet) OFFLINE_HINT else TransportErrors.classify(error)
        lastTransportErrorChain = TransportErrors.chain(error)
        // A dropped socket during approve-on-Mac pairing must not retry (a retry
        // pops a fresh Allow dialog); surface it as a no-answer timeout instead.
        if (handshake.approving) return failPair("timeout")
        teardownSocket()
        if (wantConnected) scheduleReconnect()
    }

    // The Mac answered but can't reach the machine this connection goes on to.
    internal fun relayUnavailable() {
        failureHint = RELAY_OFFLINE_ERROR
        lastTransportErrorChain = null
        teardownSocket()
        if (wantConnected) scheduleReconnect()
    }

    /** A terminal failure: stop retrying; the user must act (re-pair, fix the address). */
    internal fun fatal(message: String) {
        wantConnected = false
        cancelReconnect()
        teardownSocket()
        pendingSends.clear()
        set(State.Failed(message))
    }

    private fun scheduleReconnect() {
        if (!wantConnected) return
        val showing = backoff.schedule(failureHint) { if (wantConnected) startAttempt() } ?: return
        set(showing)
    }

    private fun startWatchdog() {
        connectWatchdog?.cancel()
        connectWatchdog = after(CONNECT_TIMEOUT_MS) {
            if (wantConnected && state != State.Ready) transientFailure()
        }
    }

    private fun cancelReconnect() = backoff.cancel()

    private fun teardownSocket() {
        connectWatchdog?.cancel()
        connectWatchdog = null
        heartbeat.stop()
        pendingHandshakeFrame = null
        authSentAt = null
        socket?.close()
        socket = null
    }

    // MARK: terminal streams

    /** Subscribe with an empty emulator: the Mac replays the current screen. */
    fun subscribe(id: String) = streams.subscribe(id)

    /**
     * Catch a terminal already on screen back up without disturbing what it shows;
     * the Mac replays the screen when it no longer holds the missed slice. A request
     * in flight already covers this, and one dropped on a dead link is covered by
     * the re-subscribe on the next `ready`.
     */
    fun resync(id: String) = streams.resync(id)

    fun unsubscribe(id: String) = streams.unsubscribe(id)

    fun showChat(id: String, chat: Boolean) = streams.showChat(id, chat)

    fun showsChat(id: String): Boolean = streams.showsChat(id)

    fun leave(id: String) = streams.leave(id)

    fun watchGit(project: String) {
        watchedProjects += project
        sendLive(Wire.gitWatch(project))
    }

    fun unwatchGit(project: String) {
        watchedProjects -= project
        sendLive(Wire.gitUnwatch(project))
    }

    internal fun set(s: State) {
        state = s
        onState?.invoke(s)
    }

    // Like `DispatchQueue.main.async`: always runs later, never inline.
    internal fun post(block: () -> Unit) {
        env.scope.launch { block() }
    }

    private fun after(millis: Long, block: () -> Unit): Job = env.scope.launch {
        delay(millis)
        block()
    }

    companion object {
        const val SERVICE_LOGS_WATCH_FEATURE = "serviceLogsWatch"
        const val FILE_UPLOAD_FEATURE = "fileUpload"
        const val DICTATION_FEATURE = "dictation"

        // `restartService` / `stopService`, and ended services reported as `exited`.
        const val SERVICE_RESTART_FEATURE = "serviceRestart"

        // `restartTerminal`: an ended terminal run again in its tab.
        const val RESTART_TERMINAL_FEATURE = "restartTerminal"

        // `restartTerminal` with `running`: an agent still running starts again once its
        // turn is over.
        const val RESTART_AGENT_FEATURE = "restartAgent"

        // `agentOptions` and `newTerminal` starting an agent; `agentSessions` and
        // `resumeSession`; `runAction` with a `prompt`; `listDir` for Files;
        // `locatePath` for a path typed into Go to File.
        const val AGENT_LAUNCH_FEATURE = "agentLaunch"

        // `newTerminal` and `runAction` starting an agent on one of the Mac's accounts.
        const val LAUNCH_ACCOUNT_FEATURE = "launchAccount"
        const val AGENT_SESSIONS_FEATURE = "agentSessions"

        // `chatSearch`: words found inside the project's past conversations.
        const val CHAT_SEARCH_FEATURE = "chatSearch"
        const val ACTION_PROMPT_FEATURE = "actionPrompt"

        // `newTerminal` with a command `typed` at the new shell's prompt.
        const val TYPED_TERMINAL_FEATURE = "terminalTyped"
        const val LIST_DIR_FEATURE = "listDir"
        const val LOCATE_PATH_FEATURE = "locatePath"

        // The tab menu's `forkTerminal`, `forkTerminalCopy`, `titleTerminal` and
        // `closeOtherTerminals`.
        const val TAB_MENU_FEATURE = "tabMenu"

        // `moveTerminal`: a tab to another project on the Mac.
        const val MOVE_TAB_FEATURE = "moveTab"

        // `continueInAgent`: a tab's conversation continued by another agent.
        const val CONTINUE_IN_AGENT_FEATURE = "continueInAgent"

        // `whenDone` on a close, and `keepTerminal`.
        const val CLOSE_WHEN_DONE_FEATURE = "closeWhenDone"
        const val REVEAL_TAB_FEATURE = "revealTab"

        // `switchTerminalAccount`, and each terminal's Claude account fields.
        const val TAB_ACCOUNT_FEATURE = "tabAccount"

        // `continueWithModel` and `continueAtReset`, and what a `limitStop` offers of them.
        const val LIMIT_WAYS_FEATURE = "limitWays"

        // `account`, `agent` and `model` on `gitGenMessage` and `gitGenPr`, and the
        // `limit` and `retried` their replies carry.
        const val AI_LIMIT_FEATURE = "aiLimit"

        // `answerAgent` from a notification's buttons, and `liveActivity` updates.
        const val ANSWER_AGENT_FEATURE = "answerAgent"
        const val REWIND_AGENT_FEATURE = "rewindAgent"

        // The Mac stops an agent and takes the prompt it hands back out of its input box.
        const val STOP_AGENT_FEATURE = "stopAgent"

        // The Mac starts agents in a permission mode, says the one Claude Code is in, and
        // switches it.
        const val AGENT_MODE_FEATURE = "agentMode"

        /** The Mac says what a chat's agent runs on, and switches its model and level. */
        const val CHAT_MODEL_FEATURE = "chatModel"

        // The Mac undoes an agent's turn from the files lpm saved as it started.
        const val UNDO_TURN_FEATURE = "undoTurn"

        // `undoFilePlan` and `undoFile`: only what a turn did to one of its files.
        const val UNDO_FILE_FEATURE = "undoFile"

        // `takeBack`: a message Claude hasn't read, out of its queue again.
        const val TAKE_BACK_FEATURE = "takeBack"

        // The Mac lists and edits the MCP servers Claude Code and Codex start.
        const val MCP_SERVERS_FEATURE = "mcpServers"

        // The Mac says what a start would miss, and sorts it out when asked.
        const val START_CHECK_FEATURE = "startCheck"

        // `startCheck` may name one service, for its ports; deleting one stops it first.
        const val START_CHECK_SERVICE_FEATURE = "startCheckService"
        const val AGENT_STATUS_FEATURE = "agentStatus"
        const val LIVE_ACTIVITY_FEATURE = "liveActivity"

        // The Mac sends its live updates again every few minutes while agents work.
        const val LIVE_ACTIVITY_REFRESH_FEATURE = "liveActivityRefresh"

        // `weeklyRecap`: the desktop's weekly recap card.
        const val WEEKLY_RECAP_FEATURE = "weeklyRecap"

        // `weeklyRecap` with `period: "month"`.
        const val RECAP_MONTH_FEATURE = "recapMonth"

        // Seen agents, `archiveStatus`, `markStatusSeen` and `markStatusUnread`.
        const val AGENT_ARCHIVE_FEATURE = "agentArchive"

        // `finishPaused`: a paused agent marked finished.
        const val FINISH_PAUSED_FEATURE = "finishPaused"

        // The Mac pauses every automation at once: `pauseJobs` and `resumeJobs`.
        const val PAUSE_JOBS_FEATURE = "pauseJobs"

        // The Mac leaves out one run of an automation: `skipJobRun`.
        const val SKIP_JOB_RUN_FEATURE = "skipJobRun"

        // What recent mail would have started an automation: `mailPreview`.
        const val MAIL_PREVIEW_FEATURE = "mailPreview"

        // A skill an automation's prompt starts with is filled in on each run.
        const val JOB_SKILLS_FEATURE = "jobSkills"

        // `limitReminders`, `setLimitReminder` and `clearLimitReminder`.
        const val LIMIT_REMINDERS_FEATURE = "limitReminders"

        // `readUsage`: a fresh usage reading of one Claude account.
        const val READ_USAGE_FEATURE = "readUsage"

        // `codexAccounts` and `setCodexAccount`.
        const val CODEX_ACCOUNTS_FEATURE = "codexAccounts"

        // `allow` on `setClaudeAccount`: an organization's account may take turns.
        const val ALLOW_CLAUDE_ACCOUNT_FEATURE = "allowClaudeAccount"

        // `generateRequests` and `answerGenerate`, and the `generateRequests` push.
        const val GENERATE_APPROVAL_FEATURE = "generateApproval"

        // `signinRequests` and `answerSignin`, and the `signinRequests` push.
        const val SIGNIN_APPROVAL_FEATURE = "signinApproval"

        // `stopSignins`: every agent browser closed and signed out, Always logins back on Ask.
        const val SIGNIN_STOP_FEATURE = "signinStop"

        // `tabShares`, `shareTab` and `shareEdit`: sharing a tab with someone, from the phone.
        const val TAB_SHARE_FEATURE = "tabShare"

        // `wake`: waking another paired machine.
        const val WAKE_FEATURE = "wake"

        // `pins` on every sidebar reply, and `sidebarPin`.
        const val PROJECT_PINS_FEATURE = "projectPins"

        // `pinned` on a note chat, and `notesPinChat`.
        const val NOTES_PIN_FEATURE = "notesPin"

        // `notesSearchOthers`: searching the notes of the other projects too.
        const val NOTES_SEARCH_OTHERS_FEATURE = "notesSearchOthers"

        // `notesMentions`: notes with their whole text, for the composer's "@" list.
        const val NOTES_MENTIONS_FEATURE = "notesMentions"

        // The Mac looks through the whole text of the memory sessions: `memorySearch`.
        const val MEMORY_SEARCH_FEATURE = "memorySearch"

        // `gitHistory`, `gitCommitFiles` and `gitCommitPatch`.
        const val GIT_HISTORY_FEATURE = "gitHistory"

        // `gitHistorySearch`: the branch's commits that match what's typed.
        const val GIT_HISTORY_SEARCH_FEATURE = "gitHistorySearch"

        // `gitChecks` and `gitChecksRerun`, and the `ci` notify switch.
        const val GIT_CHECKS_FEATURE = "gitChecks"

        // `gitCommitChecks`: how each recent commit did on CI, for History's rows.
        const val GIT_COMMIT_CHECKS_FEATURE = "gitCommitChecks"

        // `gitMergePr`, and `merge` on `gitChecks`' pull request.
        const val GIT_MERGE_FEATURE = "gitMerge"

        // `gitMergePrWhenReady`, `gitMergePrCancel`, `bypass` on `gitMergePr`, and
        // `gitMergeWatch` frames.
        const val GIT_MERGE_WHEN_READY_FEATURE = "gitMergeWhenReady"

        // `ciFixLoop`, and `fixLoop` / `fixLoopPrompt` on `gitChecks`.
        const val CI_FIX_LOOP_FEATURE = "ciFixLoop"

        // `keepAwake` and `keepAwakeSet`, and the `keepAwake` push.
        const val KEEP_AWAKE_FEATURE = "keepAwake"

        // `power`, `lockScreen`, `sleepNow` and `sleepWhenIdle`, and the `power` push.
        const val POWER_FEATURE = "power"

        // `disk` and `diskClean`, and the `disk` push.
        const val DISK_CLEAN_FEATURE = "diskClean"

        // Only lpm's login helper answers `launchLpm`: its `ready` names nothing else.
        const val LAUNCH_LPM_FEATURE = "launchLpm"

        // The `lpmCommand*` verbs, and lpm commands in the `slash` reply.
        const val LPM_COMMANDS_FEATURE = "lpmCommands"

        // `lpmCommandOtherFolder` and `lpmCommandConvert`.
        const val LPM_OTHER_SKILLS_FEATURE = "lpmOtherSkills"

        // A folder name in `lpmCommandFolder` may be a path, `Parent/Child`.
        const val LPM_NESTED_FOLDERS_FEATURE = "lpmNestedFolders"

        // `lpmCommandUsed`.
        const val LPM_COMMAND_USED_FEATURE = "lpmCommandUsed"

        // `lpmSkillShare`, `lpmSkillUpdates` and `lpmSkillUpdate`.
        const val LPM_SKILL_UPDATES_FEATURE = "lpmSkillUpdates"

        // What a skill's newer version changes; whether agents may use a skill on their own.
        const val LPM_SKILL_CHANGES_FEATURE = "lpmSkillChanges"
        const val LPM_SKILL_AGENT_USE_FEATURE = "lpmSkillAgentUse"

        // `answers`: an agent tab's newest answers.
        const val AGENT_ANSWERS_FEATURE = "agentAnswers"
        const val SESSION_ANSWERS_FEATURE = "sessionAnswers"

        // `conversationWatch` and its requests: an agent tab's conversation as a list.
        const val AGENT_CONVERSATION_FEATURE = "agentConversation"

        // `conversationImage`: the images attached to a conversation's prompts.
        const val CONVERSATION_IMAGES_FEATURE = "conversationImages"

        /** The Mac reads a subagent's own conversation, named with `agent`. */
        const val CONVERSATION_AGENTS_FEATURE = "conversationAgents"

        // `agentDialog`, and `answerAgent` with `action: "pick"`.
        const val AGENT_DIALOG_FEATURE = "agentDialog"

        // `answerAgent` with `action: "form"`, and a dialog's tabs, preview and note.
        const val AGENT_DIALOG_FORM_FEATURE = "agentDialogForm"

        // `answerAgent` with `action: "input"`, and a dialog's text boxes and "Chat about this".
        const val AGENT_DIALOG_INPUT_FEATURE = "agentDialogInput"

        // `amends` on a permission prompt's yes and no, answered with `action: "input"`.
        const val AGENT_DIALOG_AMEND_FEATURE = "agentDialogAmend"

        // `answerAgent` with `action: "mcpForm"`, and an MCP server's form as `mcpForm`.
        const val AGENT_DIALOG_MCP_FORM_FEATURE = "agentDialogMcpForm"

        // `agentDialog` and `answerAgent`'s pick with `start`: what an agent asks before it starts.
        const val AGENT_DIALOG_START_FEATURE = "agentDialogStart"

        // `gitDiscardFiles`: Discard Changes… on one file of the review.
        const val GIT_DISCARD_FILES_FEATURE = "gitDiscardFiles"

        // `git`'s `merge`: a stopped merge's conflicts, and working through them.
        const val GIT_CONFLICTS_FEATURE = "gitConflicts"

        // `gitBranchPulls`: each branch's pull request, for the Switch Branch sheet.
        const val GIT_BRANCH_PULLS_FEATURE = "gitBranchPulls"

        // `gitCreateBranch`'s `issue`: the one the branch's pull request closes.
        const val GIT_BRANCH_ISSUE_FEATURE = "gitBranchIssue"

        // `actionPopup`: an action's popup card, opened from a long press.
        const val ACTION_POPUP_FEATURE = "actionPopup"

        // `actionApp`: an action's app, opened by a tap in place of running it.
        const val ACTION_APP_FEATURE = "actionApp"

        // `gitScanSecrets`: the commit sheet's look for secrets.
        const val GIT_SCAN_SECRETS_FEATURE = "gitScanSecrets"

        // `gitFileParts`, and commits of only some of a file's changes. An older Mac would
        // commit without the picks and say nothing.
        const val GIT_COMMIT_PARTS_FEATURE = "gitCommitParts"

        // `gitBranchFiles` and `gitBranchDiffs`: Changes' Branch scope.
        const val GIT_BRANCH_DIFF_FEATURE = "gitBranchDiff"

        // `gitTurnFiles` and `gitTurnDiffs`: Changes' Last Turn scope.
        const val GIT_LAST_TURN_FEATURE = "gitLastTurn"

        // `envSecrets`, `envSecretSave`, `onePasswordItems` and `onePasswordFields`: a
        // service's secrets kept in 1Password or the Mac's Keychain.
        const val ENV_SECRETS_FEATURE = "envSecrets"

        // `gitPrDiscussion`: the review on the branch's pull request.
        const val GIT_PR_DISCUSSION_FEATURE = "gitPrDiscussion"

        // `gitReviewThreads`, `gitReviewReply` and `gitReviewResolve`: the review
        // comments still open on the pull request, answered and resolved from the phone.
        const val GIT_REVIEW_THREADS_FEATURE = "gitReviewThreads"

        // `prReviewRequests`, `prReview`, `prFiles`, `prSubmitReview`, `prReviewers`,
        // `prSetReviewers` and `prUpdateBranch`: reviewing pull requests from the phone.
        const val PR_REVIEW_FEATURE = "prReview"

        // `git` on `fileChunk`: a changed picture, before and after.
        const val GIT_PICTURES_FEATURE = "gitPictures"

        // `gitIssues` and `gitIssue`: the repository's open issues.
        const val GIT_ISSUES_FEATURE = "gitIssues"

        // `mergedCopies`, and `names` on `remove`: the desktop's offer to remove copies
        // whose pull request has merged.
        const val MERGED_COPIES_FEATURE = "mergedCopies"

        // A copy's `setup`, what it prints and stopping it.
        const val COPY_SETUP_FEATURE = "copySetup"

        // Merging a copy's commits into the project it was made from.
        const val COPY_MERGE_FEATURE = "copyMerge"

        // `prompts` on `duplicate`: a task of its own for each copy.
        const val COPY_PROMPTS_FEATURE = "copyPrompts"

        // `startFromIssue`: an agent started on an issue, in a worktree on its branch.
        const val START_FROM_ISSUE_FEATURE = "startFromIssue"

        // `from` on `startFromIssue`: the branch its worktree starts from.
        const val WORKTREE_FROM_FEATURE = "worktreeFrom"

        // `gitCheckLog`: why a check failed.
        const val GIT_CHECK_LOG_FEATURE = "gitCheckLog"

        // `writeFile`: saving an edit from the file preview.
        const val WRITE_FILE_FEATURE = "writeFile"

        /** `makeDir`: New Folder… in the folder picker. */
        const val MAKE_DIR_FEATURE = "makeDir"

        /** `checkSshProject`: an SSH project's login and folder tried before it is added. */
        const val CHECK_SSH_PROJECT_FEATURE = "checkSshProject"

        // `talkPlan` and `talkRun`: the Talk button.
        const val TALK_FEATURE = "talk"

        // `current` on `talkPlan`: a change to the plan shown, said in words.
        const val TALK_CHANGE_FEATURE = "talkChange"

        // `runAfterList`, `runAfterOptions`, `runAfterArm`, `runAfterCancel` and
        // `runAfter` frames.
        const val RUN_AFTER_FEATURE = "runAfter"

        // `tellWhen`, `tellWhenCancel` and `tellWhenList`, and what runs in a terminal.
        const val TELL_WHEN_FEATURE = "tellWhen"

        // `todos`, `todoAdd`, `todoUpdate`, `todoMove`, `todoRemove`, `todoRun` and the
        // `todos` push.
        const val TODOS_FEATURE = "todos"

        // `nextOn` on `todoAdd` and `todoUpdate`: the day a to-do waits for.
        const val TODOS_NEXT_ON_FEATURE = "todosNextOn"

        // `tab` on `todoRun`: a to-do the phone sent to that tab's agent itself.
        const val TODO_RUN_IN_TAB_FEATURE = "todoRunInTab"

        // `where: "tab"` on `todoRun`: the Mac puts a to-do in an open tab's prompt
        // box, or sends it to the tab's agent.
        const val TODO_RUN_OPEN_TAB_FEATURE = "todoRunOpenTab"

        // `todoResult`: what the run of a to-do to review left.
        const val TODO_RESULT_FEATURE = "todoResult"

        // `profiles` on `saveService`: the profiles the service starts with.
        const val SERVICE_PROFILES_FEATURE = "serviceProfiles"

        // `queued`, `queuePrompt`, `queuedSendNow`, `queuedRemove` and the `queued`
        // push: prompts sent while an agent works wait on the Mac for it to finish.
        const val QUEUED_PROMPTS_FEATURE = "queuedPrompts"

        // `historyRestore`, `deleted` in `historyDelete`'s answer, and `draft` on the
        // prompts sent, saved and queued: Undo for a deleted message, and a draft that is
        // sent once.
        const val HISTORY_RESTORE_FEATURE = "historyRestore"

        // `historyRenameFolder`: a new name for a folder of prompts.
        const val HISTORY_RENAME_FOLDER_FEATURE = "historyRenameFolder"

        // `setProjectAbout` and a duplicate's `abouts`.
        const val PROJECT_ABOUT_FEATURE = "projectAbout"

        // `linkIcon`: a site's icon for the About links on project rows.
        const val LINK_ICON_FEATURE = "linkIcon"

        // `setCopyPorts`, and each copy's own ports in the project list.
        const val COPY_PORTS_FEATURE = "copyPorts"

        // `copyScripts`, `setCopyScripts` and `allowCopyScripts`: what a project's copies run.
        const val COPY_SCRIPTS_FEATURE = "copyScripts"

        const val OFFLINE_HINT =
            "Can't reach your Mac. On cellular, make sure Tailscale is connected on both devices."

        // Certificate-pin aborts: a reconnect whose cert no longer matches the pin,
        // and a QR pairing whose cert didn't match the QR's fingerprint.
        const val IDENTITY_CHANGED_ERROR = "identity-changed"
        const val PAIR_MISMATCH_ERROR = "pair-mismatch"

        // Retryable failures where the Mac did answer: the secure handshake failed,
        // or nothing accepts on the port (lpm not running, or a stale port).
        const val SECURE_FAILED_ERROR = "secure-failed"
        const val REFUSED_ERROR = "connection-refused"

        // An address the phone can't form a URL from (approve-on-Mac pairing only).
        const val BAD_ADDRESS_REASON = "bad-address"

        // The Mac no longer holds a paired record for this phone.
        const val UNAUTHORIZED_ERROR = "device-unauthorized"

        // A Mac that removed this phone, answering a pairing code another Mac armed
        // for it or a connection carried through another Mac. Only pairing on that
        // Mac itself lets the phone back in.
        const val REVOKED_ERROR = "device-revoked"

        const val PAIRING_REJECTED_ERROR = "pairing rejected"
        const val PAIRING_UNAVAILABLE_ERROR = "pairing unavailable"
        const val NO_CREDENTIAL_ERROR = "no credential"

        // Through the Mac to one of its machines: not connected right now, or too old.
        const val RELAY_OFFLINE_ERROR = "relay-offline"
        const val RELAY_UNSUPPORTED_ERROR = "relay-unsupported"

        /** Any retryable "offline" hint — what stale-host repick and recovery react to. */
        fun isOfflineHint(message: String): Boolean =
            message == OFFLINE_HINT || message == SECURE_FAILED_ERROR || message == REFUSED_ERROR

        private const val PAIR_GUARD_MS = 35_000L
        private const val CONNECT_TIMEOUT_MS = 10_000L
    }
}
