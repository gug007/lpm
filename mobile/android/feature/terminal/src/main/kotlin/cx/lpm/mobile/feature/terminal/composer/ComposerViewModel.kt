package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.agentAsks
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.conversation.ChatCommandsStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.TakeBackStore
import cx.lpm.mobile.core.data.conversation.UndoTurnStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.dictation.projectHint
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.outbox.KeptPromptsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsState
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.NoteMentionsStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.releaseCtrl
import cx.lpm.mobile.core.data.terminals.sendsNow
import cx.lpm.mobile.core.data.terminals.toggleCtrl
import cx.lpm.mobile.core.data.terminals.typeKey
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ChatCommand
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.MachineNoun
import cx.lpm.mobile.core.model.MentionAgent
import cx.lpm.mobile.core.model.MentionNote
import cx.lpm.mobile.core.model.MentionPlace
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.ServiceInfo
import cx.lpm.mobile.core.model.SlashCommand
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.agentRowsByTerminal
import cx.lpm.mobile.core.model.mentionPath
import cx.lpm.mobile.core.model.parseCommandRun
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The terminal composer: what's typed (held here as the field's state, mirrored
 * into the terminal's [ComposerStore]), the autocomplete menus and sending.
 * Send goes through the terminal's web view, which wraps the body as a bracketed
 * paste (as the desktop does) so a multi-line prompt reaches an agent whole.
 */
@HiltViewModel(assistedFactory = ComposerViewModel.Factory::class)
class ComposerViewModel @AssistedInject constructor(
    @Assisted private val target: ComposerTarget,
    sessions: MacSessions,
    private val dictation: DictationStore
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ComposerTarget): ComposerViewModel
    }

    private val session: MacSession? = sessions[target.session]
    private val terminals = session?.store<TerminalsStore>()
    private val projects = session?.store<ProjectsStore>()
    private val composers = session?.store<ComposerSessions>()
    private val history = session?.store<HistoryStore>()
    private val serviceLogs = session?.store<ServiceLogsStore>()
    private val git = session?.store<GitStore>()
    private val conversations = session?.store<ConversationStore>()
    private val chatCommands =
        session?.stores?.filterIsInstance<ChatCommandsStore>()?.singleOrNull()

    /** The tab's chat is on screen under this composer, so an agent's own chat can be. */
    private val inChat = MutableStateFlow(false)

    // A "<service> logs" mention waiting for its reply, injected when it lands.
    private var pendingLog: PendingLog? = null

    // The terminal's composer; null once its session (a machine visit) has ended.
    private val store: ComposerStore? = composers?.store(
        target.termId,
        target.project,
        target.label
    )

    /** The message field. */
    val input = TextFieldState(store?.current?.text.orEmpty())

    // The text the field and the store last agreed on, so neither echoes the other.
    private var synced = input.text.toString()

    private val warning = MutableStateFlow<Int?>(null)

    private val dictationOwner = composerDictationOwner(target.termId)

    private val field = object : CommandField {
        override val text: String get() = currentText

        // A command's prompt in its place, or a picked one after what's typed.
        override fun replace(text: String) {
            val draft = store?.current?.activeTab?.draft
            replaceText(text)
            store?.tie(draft)
        }

        override fun outgoing(): SentDraft? {
            pushInput(currentText)
            return store?.current?.activeTab?.let { SentDraft(it) }
        }

        override fun workedOut(run: SentDraft, prompt: String, way: SendWay?) {
            pushInput(currentText)
            store?.workedOut(run, prompt) {
                showStoreText()
                if (way != null) sendComposed(onSend = null, replyTo(way), way)
            }
            showStoreText()
        }
    }

    private val lpmCommands = ComposerLpmCommands(
        session?.store<LpmCommandsStore>(),
        target.project,
        viewModelScope,
        reloadMenu = { terminals?.loadSlash(target.termId, target.project) },
        field = field
    )

    private val historyPicks = HistoryPicks(field)

    private val answers = ComposerAnswers(target, session, store)

    private val waiting = ComposerWaiting(
        store,
        terminals,
        session?.stores?.filterIsInstance<KeptPromptsStore>()?.singleOrNull(),
        target,
        viewModelScope,
        linkReady = { session?.state?.value?.isReady == true },
        listed = { session?.link?.state?.value?.listAsOf == null },
        asks = {
            session?.agentAsks(target.project, target.termId) == true ||
                askAnswer.reply() != AskReply.Prompt
        },
        onAsked = { askAnswer.hold() },
        onSent = ::noteSent
    )

    private val queueError = MutableStateFlow<String?>(null)

    private val askAnswer = ComposerAskAnswer(
        target.termId,
        target.project,
        session,
        store,
        viewModelScope,
        prefill = ::replaceText,
        warn = { warning.value = it },
        settle = ::settleSent,
        onSent = { body, draft ->
            noteSent(body, draft)
            historyPicks.dismiss()
            dictation.noteSent()
        }
    )

    private val queue = ComposerQueue(
        session?.store<QueuedPromptsStore>(),
        projects,
        terminals,
        store,
        target,
        viewModelScope,
        onRefused = { queueError.value = it }
    )

    private val resend = ComposerResend(
        target.termId,
        target.project,
        conversations,
        session?.store<AgentDialogStore>(),
        session?.stores?.filterIsInstance<UndoTurnStore>()?.singleOrNull(),
        viewModelScope,
        onRewound = ::sendInPlace
    )

    private val takeBacks = session?.stores?.filterIsInstance<TakeBackStore>()?.singleOrNull()

    /** Send while the composer edits a sent prompt: its confirmation, rewind and failure. */
    val resending: StateFlow<ComposerResendState> = resend.state

    private val issues = ComposerIssues(
        session?.store<GitExtrasStore>(),
        target.project,
        viewModelScope,
        insert = { store?.appendText(it) }
    )

    private val notes = ComposerNotes(
        session?.stores?.filterIsInstance<NoteMentionsStore>()?.singleOrNull(),
        target.project,
        viewModelScope,
        insert = { store?.appendText(it) }
    )

    // The terminals, and the project's git branches and open issues: the @-mention
    // menu's sources.
    private val mentionSources = combine(
        terminals?.state ?: flowOf(null),
        git?.state?.map { it.branches[target.project].orEmpty() }?.distinctUntilChanged()
            ?: flowOf(emptyList()),
        issues.open,
        ::Triple
    )

    val uiState: StateFlow<ComposerUiState> = combine(
        store?.state ?: flowOf(ComposerState()),
        mentionSources,
        projects?.state ?: flowOf(null),
        composers?.composerActions ?: flowOf(emptyList()),
        composers?.variantCounts ?: flowOf(emptyMap())
    ) { composer, (terms, branches, openIssues), projectsState, actions, counts ->
        val tools = target.terminalTools
        val commands = if (tools) terms.slashRows(target) else emptyList()
        val mention = mentionQuery(composer.text)
        val cli = terms.cli(target)
        ComposerUiState(
            composer = composer,
            terminalTools = tools,
            slashMatches = if (tools) slashMatches(composer.text, commands) else emptyList(),
            slashArgumentHint = if (tools) slashArgumentHint(composer.text, commands) else null,
            lpmCommands = lpmCommands.runHere(tools, cli),
            mentionActive = mention != null,
            mentions = mention?.let {
                mentionResults(
                    it,
                    terms?.mentions?.get(target.project).orEmpty(),
                    branches = branches,
                    services = projectsState?.services?.get(target.project).orEmpty(),
                    computers = terms?.mentionComputers?.get(target.project).orEmpty(),
                    issues = openIssues,
                    // An SSH project's agents run where lpm's commands don't reach.
                    agents = if (tools &&
                        projectsState?.project(target.project)?.isRemote != true
                    ) {
                        MentionAgent.list(
                            terms?.terminals?.get(target.project).orEmpty(),
                            target.termId,
                            projectsState?.project(target.project)?.let { p ->
                                agentRowsByTerminal(
                                    projectAgentRows(p, System.currentTimeMillis(), emptyMap())
                                )
                            }.orEmpty()
                        )
                    } else {
                        emptyList()
                    }
                )
            } ?: MentionResults(),
            memoryAvailable = tools && projectsState?.project(target.project)?.isRemote != true,
            terminalCli = cli,
            sendsNow = terms?.sendsNow(target.termId) == true,
            composerActions = actions,
            variantCounts = counts,
            videoSubjects = if (composer.sendState == SendState.Empty) {
                videoSubjectsOf(
                    terms?.mentions?.get(target.project).orEmpty(),
                    branches,
                    projectsState?.services?.get(target.project).orEmpty()
                )
            } else {
                VideoSubjects()
            }
        )
    }.combine(warning) { state, sendWarning -> state.copy(sendWarning = sendWarning) }
        .combine(historyPicks.restore) { state, restore -> state.copy(restore = restore) }
        .combine(lpmCommands.notice) { state, notice -> state.copy(commandNotice = notice) }
        .combine(notes.known) { state, all ->
            val fragment = mentionQuery(state.composer.text) ?: return@combine state
            state.copy(
                mentions = state.mentions.copy(notes = all.matching(target.project, fragment))
            )
        }
        .combine(issues.error) { state, error -> state.copy(issueError = error) }
        .combine(queue.state) { state, queued -> state.copy(queue = queued) }
        .combine(queueError) { state, error -> state.copy(queueError = error) }
        .combine(dictation.state) { state, take ->
            state.copy(dictation = take, dictationOwner = dictationOwner)
        }
        .combine(answers.state) { state, answer -> state.copy(answer = answer) }
        .combine(askAnswer.state) { state, ask -> state.copy(ask = ask) }
        .combine(askAnswer.problem) { state, problem -> state.copy(askProblem = problem) }
        .combine(askAnswer.choice) { state, choice -> state.copy(askChoice = choice) }
        .combine(askAnswer.asksBeforeStart) { state, asks -> state.copy(asksBeforeStart = asks) }
        .combine(
            takeBacks?.state?.map { it.stayed[target.termId] }?.distinctUntilChanged()
                ?: flowOf(null)
        ) { state, stayed -> state.copy(stayed = stayed) }
        .combine(
            combine(
                conversations?.state?.map { it.openAgents[target.termId] }?.distinctUntilChanged()
                    ?: flowOf(null),
                inChat
            ) { agent, chat -> agent.takeIf { chat } }.distinctUntilChanged()
        ) { state, agent -> state.copy(openAgent = agent) }
        .combine(
            terminals?.state?.map { it.ctrlHeld == target.termId }?.distinctUntilChanged()
                ?: flowOf(false)
        ) { state, held -> state.copy(ctrlHeld = held) }
        .combine(session?.link?.views ?: flowOf(null)) { state, view ->
            state.copy(noun = view?.noun ?: "Mac")
        }
        .combine(session?.link?.state ?: flowOf(null)) { state, link ->
            val unsaid = link?.takeIf { it.latency.isSlow && !it.slowHintShown }
            state.copy(slowLinkMs = unsaid?.latency?.ms)
        }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            ComposerUiState(composer = store?.current ?: ComposerState())
        )

    val dictationMeter get() = dictation.meter
    val needsMicrophone: Boolean get() = dictation.needsMicrophone

    init {
        viewModelScope.launch {
            snapshotFlow { input.text.toString() }.collect { pushInput(it) }
        }
        notes.follow(snapshotFlow { mentionQuery(input.text.toString()) })
        serviceLogs?.let { logs -> viewModelScope.launch { logs.state.collect(::flushPendingLog) } }
        viewModelScope.launch {
            snapshotFlow { slashQuery(input.text.toString()) != null }
                .distinctUntilChanged()
                .collect { open -> if (open && lpmCommandsHere()) lpmCommands.menuOpened() }
        }
        composers?.let { composers ->
            viewModelScope.launch {
                composers.keptBack.map { it[target.termId] }.distinctUntilChanged()
                    .filterNotNull().collect { asks ->
                        if (asks) askAnswer.hold() else warning.value = R.string.composer_not_sent
                        composers.saidKept(target.termId)
                    }
            }
        }
        store?.let { store ->
            viewModelScope.launch {
                store.state.map { it.text }.distinctUntilChanged().collect { text ->
                    if (text == synced) return@collect
                    synced = text
                    input.setTextAndPlaceCursorAtEnd(text)
                }
            }
        }
    }

    private fun pushInput(text: String) {
        if (text == synced) return
        synced = text
        store?.setText(text)
    }

    private val currentText: String get() = input.text.toString()

    /** Write the field programmatically, as typing would (it's mirrored to the Mac). */
    private fun replaceText(text: String) {
        input.setTextAndPlaceCursorAtEnd(text)
        pushInput(text)
    }

    /** The composer came on screen: fetch what its menus offer. */
    fun onAppear() {
        if (target.terminalTools) {
            terminals?.loadSlash(target.termId, target.project)
            terminals?.loadHistory(target.project)
        }
        terminals?.loadMentions(target.project)
        composers?.loadComposerActions()
        projects?.loadServices(target.project)
        git?.loadBranches(target.project)
        issues.load()
    }

    fun setFocused(focused: Boolean) {
        store?.isEditorFocused = focused
    }

    /** A special key: its raw sequence goes straight to the terminal, with Control while ctrl holds. */
    fun key(sequence: String) {
        terminals?.typeKey(target.termId, sequence)
    }

    fun toggleCtrl() {
        terminals?.toggleCtrl(target.termId)
    }

    /**
     * A command key types its command and runs it, as History's Send Now does; held ctrl
     * has nothing to go with, so it lets go.
     */
    fun runCommand(text: String) {
        terminals?.releaseCtrl(target.termId)
        sendRaw(text)
    }

    // MARK: sending

    /**
     * Send the active tab — to [onSend] when the composer has its own destination
     * (an automation's reply), else into the terminal, or while the agent's question
     * waits, into its text box. True when it went out.
     */
    fun send(onSend: ((String) -> Unit)? = null): Boolean = send(onSend, SendWay.Now)

    /** Sends, with the chat left where it's being read. */
    fun sendWithoutScrolling(): Boolean = send(onSend = null, SendWay.Staying)

    private fun send(onSend: ((String) -> Unit)?, way: SendWay): Boolean {
        if (lpmCommands.expanding || dictation.state.value.isActive(dictationOwner)) return false
        if (resend.pending) return false
        pushInput(input.text.toString())
        if (askAnswer.active) return answerAsk(approve = false)
        val composer = store?.current
        if (onSend == null && composer != null) {
            resend.send(composer) { store.edit(null) }?.let { return it }
        }
        return sendAs(onSend, askReply(onSend), way)
    }

    /** Claude went back to before the prompt composer tab [tab] edits: it goes in its place. */
    private fun sendInPlace(tab: String): Boolean {
        val store = store ?: return false
        val index = store.current.tabs.indexOfFirst { it.id == tab }
        if (index < 0) return false
        store.switchTab(index)
        store.edit(null)
        showStoreText()
        return sendAs(onSend = null, AskReply.Prompt).also { showStoreText() }
    }

    /** The field shows the active tab at once, through tab changes its watch can miss. */
    private fun showStoreText() {
        val text = store?.current?.text ?: return
        synced = text
        if (input.text.toString() != text) input.setTextAndPlaceCursorAtEnd(text)
    }

    /** A message left the field a moment after its Send; what was typed since stays. */
    private fun settleSent(sent: SentDraft) {
        pushInput(input.text.toString())
        store?.afterSend(sent)
        showStoreText()
    }

    private fun sendAs(
        onSend: ((String) -> Unit)?,
        reply: AskReply,
        way: SendWay = SendWay.Now
    ): Boolean {
        // While the agent's question waits, a typed `/name` is its answer as written.
        val runsCommand = reply == AskReply.Prompt && answers.kind == null && lpmCommandsHere()
        if (runsCommand && lpmCommands.runTyped(slashRows(), terminalCli(), way)) return true
        return sendComposed(onSend, reply, way)
    }

    /** The message box goes back to what it held before the edit. */
    fun cancelEdit() = store?.cancelEdit()

    /** The resend confirmation's answer; [code] restores the files too. */
    fun resendRewinding(code: Boolean) = resend.answer(code)

    fun dismissResendAsk() = resend.dismissAsk()

    fun dismissResendFailure() = resend.dismissFailure()

    /**
     * Writes the active tab in the box of the agent's question the field answers, with a
     * yes when [approve]; true once it's on its way.
     */
    fun answerAsk(approve: Boolean): Boolean {
        if (dictation.state.value.isActive(dictationOwner)) return false
        pushInput(input.text.toString())
        val composer = store?.current ?: return false
        return askAnswer.send(composer.sendState, composer.activeTab, approve)
    }

    /** Puts the answer away; what's written stays. */
    fun cancelAsk() = askAnswer.cancel()

    /** Sends the message with the yes or the no it was held for. */
    fun sendWithAnswer(answer: AgentDialogOption): Boolean {
        if (dictation.state.value.isActive(dictationOwner)) return false
        pushInput(input.text.toString())
        val composer = store?.current ?: return false
        return askAnswer.sendWith(answer, composer.sendState, composer.activeTab)
    }

    fun cancelAskChoice() = askAnswer.cancelChoice()

    fun dismissAskProblem() = askAnswer.dismissProblem()

    fun dismissStayed() {
        takeBacks?.dismiss(target.termId)
    }

    /** The composer came on screen or left it, where the chat's question card can write. */
    fun composerShown(on: Boolean) = askAnswer.composerShown(on) {
        pushInput(input.text.toString())
        store?.current?.let { askAnswer.boxed(it.sendState, it.activeTab) } ?: BoxedWords.None
    }

    /** Hold the active tab on the Mac until the agent at work is done. */
    fun sendWhenDone(): Boolean {
        if (lpmCommands.expanding || dictation.state.value.isActive(dictationOwner)) return false
        // Queued, it would go in at the chat's end, not in the edited prompt's place.
        if (!queue.canQueue() || store?.current?.editing != null) return false
        return sendAs(onSend = null, replyTo(SendWay.WhenDone), SendWay.WhenDone)
    }

    /** What a message sent [way] does while the agent's question waits: a queued one waits too. */
    private fun replyTo(way: SendWay): AskReply =
        if (way == SendWay.WhenDone) AskReply.Prompt else askReply(null)

    /** [reply] is what the message does while the agent's question waits, read once per Send. */
    private fun sendComposed(
        onSend: ((String) -> Unit)?,
        reply: AskReply,
        way: SendWay = SendWay.Now
    ): Boolean {
        pushInput(input.text.toString())
        val composer = store?.current
        val state = composer?.sendState ?: SendState.Empty
        if (reply is AskReply.Answer && composer != null &&
            (state is SendState.Ready || state is SendState.DroppedFailures)
        ) {
            return askAnswer.sendToQuestion(reply.target, state, composer.activeTab)
        }
        if (reply is AskReply.Choose && composer != null && answers.kind == null &&
            state != SendState.Empty && !isCommand(composer.text)
        ) {
            return askAnswer.offer(reply.choice)
        }
        return when (state) {
            SendState.Empty ->
                uiState.value.videoIdle &&
                    deliver(answers.outgoing(VideoSubject.Default.prompt), onSend, reply = reply)

            SendState.Pending -> {
                warning.value = R.string.composer_still_uploading
                false
            }

            is SendState.Ready -> deliver(answers.outgoing(state.body), onSend, way, reply)

            is SendState.DroppedFailures ->
                deliver(answers.outgoing(state.body), onSend, way, reply).also { sent ->
                    if (sent) warning.value = R.string.composer_dropped_failures
                }
        }
    }

    /** Ask this terminal's agent for a video about [subject], with nothing typed. */
    fun sendVideo(subject: VideoSubject, onSend: ((String) -> Unit)? = null): Boolean =
        deliver(answers.outgoing(subject.prompt), onSend)

    /**
     * What a message does now; one with its own destination is never the question's, nor one
     * written in a helper's chat, which waits for the question to be answered.
     */
    private fun askReply(onSend: ((String) -> Unit)?): AskReply = when {
        onSend != null -> AskReply.Prompt

        openCodeAsks() -> AskReply.Wait

        else -> askAnswer.reply().let {
            if (it != AskReply.Prompt && helper() != null) AskReply.Wait else it
        }
    }

    /** The agent whose own chat shows over the tab's. */
    private fun helper(): OpenAgent? = conversations?.state?.value?.openAgents?.get(target.termId)
        ?.takeIf { inChat.value }

    /** What OpenCode asks isn't read, but Enter picks its highlighted answer too. */
    private fun openCodeAsks(): Boolean =
        terminalCli() == "opencode" && agentState() == AgentState.NeedsYou

    private fun lpmCommandsHere(): Boolean =
        lpmCommands.runHere(target.terminalTools, terminalCli())

    private fun terminalCli(): String = terminals?.state?.value.cli(target)

    private fun slashRows() = terminals?.state?.value.slashRows(target)

    /**
     * Sent [SendWay.WhenDone], the prompt waits on the Mac for the agent at work to finish;
     * sent while the Mac is away, it waits above the composer instead.
     */
    private fun deliver(
        body: String,
        onSend: ((String) -> Unit)?,
        way: SendWay = SendWay.Now,
        reply: AskReply = askReply(onSend)
    ): Boolean {
        val tab = store?.current?.activeTab
        if (!dispatch(body, onSend, way, reply, todo = tab?.todo, draft = tab?.draft)) {
            return false
        }
        retireSent()
        return true
    }

    /** The prompt went out, so it leaves the field, down to whatever [sent] left out. */
    private fun retireSent(sent: SentDraft? = null) {
        if (sent != null) settleSent(sent) else store?.afterSend()
        answers.turnOff()
        historyPicks.dismiss()
        dictation.noteSent()
    }

    /** A reply from the key bar goes out as Send would send it, and leaves the draft be. */
    fun sendReply(text: String): Boolean = dispatch(text, onSend = null)

    /**
     * Sends a prompt, or has it wait on the Mac, or with [waits] on the phone; false when it
     * can't go. Every message sent now comes through here, and while the agent's question
     * waits it stays, as Enter in the terminal would pick the highlighted answer. [todo] is
     * the to-do the prompt is, which runs once it's sent, and [draft] the saved draft it was
     * opened from, which that message then is.
     */
    private fun dispatch(
        body: String,
        onSend: ((String) -> Unit)?,
        way: SendWay = SendWay.Now,
        reply: AskReply = askReply(onSend),
        waits: Boolean = true,
        todo: String? = null,
        draft: String? = null
    ): Boolean {
        if (way != SendWay.WhenDone) {
            chatCommand(body, onSend)?.let { return askChat(it, body, draft) }
        }
        when {
            way == SendWay.WhenDone -> queue.queue(forwarded(body), todo, draft)

            reply != AskReply.Prompt -> {
                warning.value = null
                return askAnswer.hold()
            }

            sendNow(body, onSend, stay = way == SendWay.Staying, todo) -> noteSent(body, draft)

            waits && waiting.queueIfAway(forwarded(body), todo, draft) -> Unit

            else -> {
                warning.value = R.string.composer_not_sent
                return false
            }
        }
        return true
    }

    private fun sendNow(
        text: String,
        onSend: ((String) -> Unit)?,
        stay: Boolean,
        todo: String?
    ): Boolean {
        if (onSend != null) {
            onSend(text)
            return true
        }
        return terminals?.submit(target.termId, forwarded(text), stay, todo) == true
    }

    /** A prompt as the terminal gets it, for Claude to pass on while an agent at work is open. */
    private fun forwarded(text: String): String {
        val agent = helper()?.takeIf { it.working && terminalCli() == "claude" }
        return agent?.let { ConversationAgentsTray.forwarded(it.name, text) } ?: text
    }

    /** /rewind or /status sent while the tab shows its chat, which answers it there. */
    private fun chatCommand(text: String, onSend: ((String) -> Unit)?): ChatCommand? {
        if (onSend != null || !inChat.value) return null
        val command = ChatCommand.of(text) ?: return null
        return command.takeIf { chatCommands?.answersInChat(it, terminalCli()) == true }
    }

    private fun agentState(): AgentState? = projects?.state?.value?.project(target.project)
        ?.let { agentRow(it, target.termId, System.currentTimeMillis())?.state }

    /** The chat opens [command]; a rewind waits for a turn under way to end. */
    private fun askChat(command: ChatCommand, body: String, draft: String?): Boolean {
        val state = agentState()
        if (command == ChatCommand.Rewind &&
            (state == AgentState.Working || state == AgentState.NeedsYou)
        ) {
            warning.value = R.string.composer_rewind_working
            return false
        }
        chatCommands?.ask(command, target.termId)
        noteSent(body, draft)
        return true
    }

    /** The tab's chat came on screen under this composer, or left it. */
    fun chatShown(on: Boolean) {
        inChat.value = on
    }

    /** Back from an agent's own chat to the tab's. */
    fun backToMain() {
        conversations?.openAgent(target.termId, null)
    }

    /** What a prompt that went out leaves behind: history and Most used. */
    private fun noteSent(sent: String, draft: String?) {
        val body = ConversationAgentsTray.typed(sent)
        if (body.isNotBlank()) {
            terminals?.recordHistory(target.project, target.termId, target.label, body, draft)
        }
        noteSentCommand(body)
    }

    fun editWaiting(id: String) {
        waiting.edit(id)
    }

    fun retryWaiting(id: String) = waiting.retry(id)

    /** Text straight into the terminal, leaving the tab alone ("Send now"). */
    fun sendRaw(text: String, draft: String? = null, onSend: ((String) -> Unit)? = null) {
        if (text.isNotBlank()) dispatch(text, onSend, waits = false, draft = draft)
    }

    /** What "Run in duplicates" runs here and in the copies; null while a file is on its way. */
    fun firstCopy(total: Int): FirstCopy? {
        pushInput(input.text.toString())
        val tab = store?.current?.activeTab ?: return null
        if (tab.attachments.any { it.isPending }) {
            warning.value = R.string.composer_still_uploading
            return null
        }
        val terminal = terminals?.state?.value.terminal(target)
        return FirstCopy(tab, total - 1, terminal?.action.orEmpty(), terminal?.cli.orEmpty())
    }

    /**
     * The first run of "Run in duplicates": this terminal gets the prompt too, [body] as
     * edited in the sheet. What it wasn't sent stays in the field: all of it when the prompt
     * is blank or can't go.
     */
    fun sendFirstCopy(first: FirstCopy, body: String) {
        val tab = first.tab
        if (body.isBlank() ||
            !dispatch(body, onSend = null, waits = false, todo = tab.todo, draft = tab.draft)
        ) {
            return
        }
        retireSent(SentDraft.uploaded(tab))
        if (tab.attachments.any { it.isFailed }) warning.value = R.string.composer_dropped_failures
    }

    /** Counts a sent message that runs one of the agent's commands; an lpm skill counts on expanding. */
    private fun noteSentCommand(text: String) {
        val name = parseCommandRun(text)?.name ?: return
        val row = slashRows().firstOrNull { it.name.equals(name, ignoreCase = true) } ?: return
        if (!row.isLpm) {
            session?.store<LpmCommandsStore>()?.noteCommandUsed(
                target.project,
                row.name
            )
        }
    }

    fun saveDraft() {
        val text = currentText
        if (text.isBlank()) return
        pushInput(text)
        history?.saveDraft(
            text,
            target.project,
            target.termId,
            target.label,
            draft = store?.current?.activeTab?.draft
        )
        warning.value = R.string.composer_saved_to_drafts
    }

    fun dismissWarning() {
        warning.value = null
    }

    // MARK: dictation

    fun startDictation() {
        val composer = store ?: return
        val tabId = composer.current.activeTab.id
        dictation.start(
            dictationOwner,
            target.session,
            hint = projectHint(target.project)
        ) { words ->
            composer.appendDictated(words, tabId)
        }
    }

    fun stopDictation() = dictation.stop()

    fun cancelDictation() = dictation.cancel()

    fun resendDictation() = dictation.resend()

    fun refuseDictation() = dictation.refuse(dictationOwner)

    /** The composer left the screen: its take ends, and the words stay in the draft. */
    fun leaveDictation() = dictation.leave(dictationOwner)

    // MARK: autocomplete

    fun pickSlash(command: SlashCommand) {
        if (command.isLpm && lpmCommands.pick(command, terminalCli())) return
        replaceText(replacingFragment(currentText, '/', "/${command.name} "))
    }

    fun dismissCommandNotice() = lpmCommands.dismissNotice()

    /** The field's text, for "Save as command". */
    val draftText: String get() = currentText.trim()

    fun pickPath(path: String) = replaceMention(
        "@${mentionPath(path, terminalCli(), windows = uiState.value.noun == MachineNoun.PC)} "
    )

    fun pickBranch(branch: String) = replaceMention("@$branch ")

    /** A place on another computer goes in as the Mac wrote it, without an "@". */
    fun pickPlace(place: MentionPlace) = replaceMention("${place.insert} ")

    /** Another agent tab goes in as its name, id and how to wait on it, without an "@". */
    fun pickAgent(agent: MentionAgent) = replaceMention("${agent.insert} ")

    fun pickIssue(issue: RepoIssue) {
        stripMentionFragment()
        issues.pick(issue)
    }

    fun pickNote(note: MentionNote) {
        stripMentionFragment()
        notes.pick(note)
    }

    fun dismissIssueError() = issues.dismissError()

    fun dismissQueueError() {
        queueError.value = null
    }

    fun editQueued(prompt: QueuedPrompt) = queue.edit(prompt)

    fun removeQueued(prompt: QueuedPrompt) = queue.remove(prompt)

    fun sendQueuedNow(prompt: QueuedPrompt) = queue.sendNow(prompt)

    fun resumeQueue(tabKey: String) = queue.resume(tabKey)

    fun dismissSlowLink() {
        session?.link?.markSlowHintShown()
    }

    private fun replaceMention(replacement: String) {
        val text = currentText
        if ('@' !in text) return
        replaceText(replacingFragment(text, '@', replacement))
    }

    private fun stripMentionFragment() {
        val text = currentText
        if ('@' in text) replaceText(text.substringBeforeLast('@'))
    }

    fun pickTerminalOutput() {
        stripMentionFragment()
        terminals?.captureTerminalOutput(target.termId, CONTEXT_LINES) { text ->
            store?.appendText(contextBlock("Terminal output", text), spaced = false)
        }
    }

    fun pickServiceLog(service: ServiceInfo) {
        val logs = serviceLogs ?: return
        val pane = service.paneIndex ?: return
        stripMentionFragment()
        pendingLog = PendingLog(logs.key(target.project, pane), "${service.name} logs")
        logs.fetch(target.project, pane, CONTEXT_LINES)
    }

    private fun flushPendingLog(state: ServiceLogsState) {
        val pending = pendingLog ?: return
        val text = state.results[pending.key] ?: return
        pendingLog = null
        serviceLogs?.consume(pending.key)
        store?.appendText(contextBlock(pending.label, text), spaced = false)
    }

    /** In an empty field, the prompt is the saved draft [draft] it was opened from, if any. */
    fun loadFromHistory(picked: String, draft: String? = null) {
        val empty = currentText.isBlank()
        if (historyPicks.pick(picked, store?.current?.activeTab?.id)) warning.value = null
        if (empty) store?.tie(draft)
    }

    fun restore(restore: ComposerRestore) = store?.restoreText(restore.text, restore.tab)

    fun dismissRestore() = historyPicks.dismiss()

    fun insertInvocation(invocation: String) = replaceText(joined(currentText, invocation))

    // MARK: tabs and attachments

    fun newTab() = store?.newTab()

    fun switchTab(index: Int) = store?.switchTab(index)

    fun closeTab(index: Int) = store?.closePrompt(index)

    /** Undo of a closed prompt. */
    fun reopenPrompt() = store?.reopenPrompt()

    fun forgetClosed() = store?.forgetClosed()

    fun addPicked(sources: List<PickedUri>) = store?.addPicked(sources)

    fun addImage(source: PickedUri) = store?.addImage(source)

    fun addFiles(sources: List<PickedUri>) = sources.forEach { store?.addFile(it) }

    fun retryUpload(id: String) = store?.retryUpload(id)

    fun removeAttachment(id: String) = store?.removeAttachment(id)

    fun dismissUploadError() = store?.dismissUploadError()

    fun dismissTodoNotice() = store?.dismissTodoNotice()

    // MARK: rewrite

    fun startRewrite(instruction: String, key: String) {
        pushInput(input.text.toString())
        store?.startTransform(instruction, uiState.value.variants(key))
    }

    fun setVariants(key: String, count: Int) {
        composers?.setVariantCount(key, count)
    }

    fun cancelRewrite() = store?.cancelTransform()

    fun applyVariant(text: String) = store?.applyVariant(text)

    fun variantsDismissed() = store?.variantsSheetDismissed()

    fun dismissRewriteError() = store?.dismissTransformError()

    // MARK: answers other than text

    fun toggleAnswer(kind: AnswerKind) = answers.toggle(kind)

    fun answerOff() = answers.turnOff()

    private class PendingLog(val key: String, val label: String)

    private companion object {
        const val CONTEXT_LINES = 200
    }
}
