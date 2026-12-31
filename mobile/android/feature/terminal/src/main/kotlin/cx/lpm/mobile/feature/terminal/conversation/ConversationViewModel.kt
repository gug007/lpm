package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.AgentLaunchState
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.data.agents.WriteOutcome
import cx.lpm.mobile.core.data.conversation.AskedStepStore
import cx.lpm.mobile.core.data.conversation.ChatCommandsStore
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.ConversationList
import cx.lpm.mobile.core.data.conversation.ConversationSeen
import cx.lpm.mobile.core.data.conversation.ConversationState
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.data.conversation.TakeBackStore
import cx.lpm.mobile.core.data.conversation.firstNew
import cx.lpm.mobile.core.data.conversation.stillSending
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.markSessionRead
import cx.lpm.mobile.core.data.projects.markSessionUnread
import cx.lpm.mobile.core.data.session.MacFileBytes
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.todos.TodosState
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentSession
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AgentVideoPlace
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ChatCommand
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.ConversationDrawnRows
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationForkMark
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationNotices
import cx.lpm.mobile.core.model.ConversationPace
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationPreview
import cx.lpm.mobile.core.model.ConversationPromptAhead
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoScope
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.cancels
import cx.lpm.mobile.core.model.finishedAgent
import cx.lpm.mobile.core.model.lastReply
import cx.lpm.mobile.core.model.livePlan
import cx.lpm.mobile.core.model.oldestAt
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.model.with
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.ask
import cx.lpm.mobile.core.ui.media.ConversationMediaPictures
import cx.lpm.mobile.core.ui.resume.ResumeRow
import cx.lpm.mobile.core.ui.resume.agentSessionTime
import cx.lpm.mobile.feature.terminal.composer.AskAnswerStore
import cx.lpm.mobile.feature.terminal.composer.AskAnswerTarget
import cx.lpm.mobile.feature.terminal.composer.BoxedWords
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import java.time.LocalDate
import java.util.Locale
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** The terminal whose conversation is shown. */
data class ConversationTarget(val terminal: String, val project: String, val session: SessionKey)

/** What a chat with nothing in it yet can start from: recent conversations and the next to-dos. */
data class ConversationStart(
    val recent: List<ResumeRow> = emptyList(),
    val todos: List<Todo> = emptyList()
)

/** Which agent's own chat shows over the tab's, and whether the list of agents is folded. */
data class ConversationAgentsShown(val open: String? = null, val folded: Boolean = false)

/** An agent tab's conversation: followed while its screen shows, with what it waits on. */
@HiltViewModel(assistedFactory = ConversationViewModel.Factory::class)
class ConversationViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationViewModel
    }

    private val session = sessions[target.session]
    private val conversations = session?.store<ConversationStore>()
    private val dialogs = session?.store<AgentDialogStore>()
    private val projects = session?.store<ProjectsStore>()
    private val answers = session?.store<AskAnswerStore>()
    private val terminals = session?.stores?.filterIsInstance<TerminalsStore>()?.singleOrNull()
    private val launch = session?.stores?.filterIsInstance<AgentLaunchStore>()?.singleOrNull()
    private val todos = session?.stores?.filterIsInstance<TodosStore>()?.singleOrNull()

    /** Where this tab's chat and its forks part. */
    private val forks = terminals?.state?.map(::forksOf)?.distinctUntilChanged()
        ?: flowOf(emptyList())
    private val chatCommands =
        session?.stores?.filterIsInstance<ChatCommandsStore>()?.singleOrNull()
    private val takeBacks = session?.stores?.filterIsInstance<TakeBackStore>()?.singleOrNull()
    private val askedSteps = session?.stores?.filterIsInstance<AskedStepStore>()?.singleOrNull()

    /** /rewind or /status sent from the composer for this chat to open. */
    val askedCommand: StateFlow<ChatCommand?> =
        chatCommands?.asked?.map { it[target.terminal] }
            ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
            ?: MutableStateFlow(null)

    /** The pictures and videos' stills answers name, fetched as their rows show. */
    internal val media = ConversationMediaPictures(
        session?.stores?.filterIsInstance<MacFileBytes>()?.firstOrNull(),
        viewModelScope,
        target.project
    )

    // Before uiState, which builds its first state as the model is made.
    private val pace = ConversationPace()
    private val promptAhead = ConversationPromptAhead()
    private val drawnRows = ConversationDrawnRows()

    /** The turns the reader stayed in as they sent a prompt, which don't fold. */
    private val held = MutableStateFlow(emptySet<String>())

    /** The agent's status once it's held for [ConversationPace.WAIT_MS]; null while it changes. */
    private val settled = MutableStateFlow<Boolean?>(null)

    val uiState: StateFlow<ConversationUiState> =
        if (session == null || conversations == null || dialogs == null || projects == null) {
            MutableStateFlow(ConversationUiState(connected = false))
        } else {
            combine(
                combine(conversations.state, conversations.seen.visits, forks, held, ::shown)
                    .distinctUntilChanged(),
                conversations.state.map(::fetched).distinctUntilChanged(),
                combine(
                    projects.state,
                    settled,
                    answers?.targets ?: flowOf(emptyMap()),
                    answers?.composers ?: flowOf(emptyMap()),
                    ::Status
                ),
                dialogs.state,
                session.state,
                ::build
            )
                .stateIn(
                    viewModelScope,
                    SharingStarted.WhileSubscribed(5_000),
                    build(
                        shown(
                            conversations.state.value,
                            conversations.seen.visits.value,
                            terminals?.state?.value?.let(::forksOf).orEmpty(),
                            held.value
                        ),
                        fetched(conversations.state.value),
                        Status(
                            projects.state.value,
                            settled.value,
                            answers?.targets?.value.orEmpty(),
                            answers?.composers?.value.orEmpty()
                        ),
                        dialogs.state.value,
                        session.state.value
                    )
                )
        }

    /**
     * This tab's conversation; its rows are folded again only when it changes, not
     * when a call's detail or an image comes in.
     */
    private data class Shown(
        val list: ConversationList,
        val visit: ConversationSeen.Visit?,
        val forks: List<ConversationForkMark>,
        val unfolded: Set<String>,
        val places: List<AgentVideoPlace.Key>
    ) {
        val firstNew by lazy { visit?.firstNew(list.items) }
        private val finished by lazy {
            ConversationRow.rows(
                list.items,
                splitAt = firstNew,
                forks = forks,
                unfolded = unfolded
            ).with(places, list.items)
        }
        private val going by lazy {
            val items = ConversationAsk.withoutQuestion(list.items)
            ConversationRow.rows(
                items,
                live = true,
                splitAt = firstNew,
                forks = forks,
                unfolded = unfolded
            ).with(places, list.items)
        }
        val links by lazy { ConversationFileLinks(list.items) }
        val plan by lazy { ConversationRow.livePlan(list.items) }
        val stopped by lazy { ConversationNotices.stoppedAfter(list.items) }
        val compacted by lazy { ConversationNotices.lastCompacted(list.items) }
        val preview by lazy { ConversationPreview.edit(list.items) }

        fun rows(live: Boolean): List<ConversationRow> = if (live) going else finished
    }

    private fun shown(
        conversations: ConversationState,
        visits: Map<String, ConversationSeen.Visit>,
        forks: List<ConversationForkMark>,
        unfolded: Set<String>
    ): Shown {
        val list = conversations.lists[target.terminal] ?: ConversationList()
        return Shown(
            // How far a video is moves none of the rows, only where one goes does.
            list = list.copy(videos = null, agentVideos = emptyList()),
            visit = visits[target.terminal],
            forks = forks,
            unfolded = unfolded,
            places = list.agentVideos.map { AgentVideoPlace.Key(it) }
        )
    }

    /** Keeps [turns] from folding; none once the reader is back at the end. */
    fun holdTurns(turns: Set<String>) {
        held.value = turns
    }

    private fun tab(terminals: TerminalsState): TerminalInfo? =
        terminals.terminals[target.project]?.firstOrNull { it.id == target.terminal }

    private fun forksOf(terminals: TerminalsState): List<ConversationForkMark> =
        tab(terminals)?.forks.orEmpty()

    /** Another of the project's tabs, by its terminal id. */
    fun terminal(id: String): TerminalInfo? =
        terminals?.state?.value?.terminals?.get(target.project)?.firstOrNull { it.id == id }

    /** Read while the chat shows nothing yet; asked for by [loadStart]. */
    val start: StateFlow<ConversationStart> =
        if (terminals == null || launch == null || todos == null || projects == null) {
            MutableStateFlow(ConversationStart())
        } else {
            combine(terminals.state, launch.state, todos.state, ::startOf)
                .distinctUntilChanged()
                .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ConversationStart())
        }

    private val readsChats: Boolean
        get() {
            val project = projects?.state?.value?.projects?.firstOrNull {
                it.name == target.project
            }
            return project != null && launch?.canResumeSessions(project) == true
        }

    private fun startOf(
        terminals: TerminalsState,
        launch: AgentLaunchState,
        todos: TodosState
    ): ConversationStart {
        val zone = clock.zone
        val today = LocalDate.now(clock)
        val recent = if (readsChats) {
            launch.sessions[target.project]?.rows.orEmpty()
                .filter { it.openIn != target.terminal && it.title.isNotEmpty() }
                .take(RECENT_CHATS)
                .map {
                    ResumeRow(it, agentSessionTime(it.updatedAt, today, zone, Locale.getDefault()))
                }
        } else {
            emptyList()
        }
        val next = if (todos.runsInTabs && tab(terminals)?.cli?.isNotEmpty() == true) {
            TodoListing.waiting(todos.items, TodoScope.Project(target.project))
                .filter { it.nextOn.isEmpty() }
                .take(TodoListing.UP_NEXT)
        } else {
            emptyList()
        }
        return ConversationStart(recent, next)
    }

    /** Asks for the project's recent conversations, for the chat's start. */
    fun loadStart() {
        if (readsChats) launch?.loadSessions(target.project, "")
    }

    /** Opens [agentSession]'s tab, or resumes it in a new one. */
    fun openSession(agentSession: AgentSession, open: (TerminalInfo) -> Unit) {
        val launch = launch ?: return
        launch.openTab(agentSession, target.project)?.let(open)
            ?: launch.resumeSession(agentSession, target.project, open)
    }

    /** Sends [todo] to this tab's agent and has it show Running here. */
    fun startTodo(todo: Todo, send: (String) -> Boolean) {
        val tab = terminals?.state?.value?.let(::tab) ?: return
        if (!send(todo.text)) return
        todos?.runInTab(todo, tab.cli, tab.id)
    }

    /** The Mac keeps to-dos, so words of the chat can be one. */
    val keepsTodos: StateFlow<Boolean> = todos?.state?.map { it.available }
        ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)
        ?: MutableStateFlow(false)

    /** Keeps [words] as a to-do of the project; false when there's no Mac to keep them. */
    fun keepAsTodo(words: String): Boolean {
        val tab = terminals?.state?.value?.let(::tab) ?: return false
        return session?.keepAsTodo(tab, words) == true
    }

    /** What rows asked the Mac for, opened calls and prompts' images, and the chat's videos. */
    private data class Fetched(
        val details: Map<String, ConversationDetail>,
        val held: Map<String, ConversationDetail.Parts>,
        val images: Map<String, ConversationImage>,
        val videos: List<AnswerVideo>?,
        val agentVideos: List<AgentVideo>
    )

    private fun fetched(conversations: ConversationState): Fetched {
        val list = conversations.lists[target.terminal]
        return Fetched(
            conversations.details,
            conversations.held,
            conversations.images,
            list?.videos,
            list?.agentVideos.orEmpty()
        )
    }

    /**
     * The projects with the agents' status, that status once it's held, the questions
     * message boxes write answers for, and the message boxes on screen.
     */
    private data class Status(
        val projects: ProjectsState,
        val settled: Boolean?,
        val composing: Map<String, AskAnswerTarget>,
        val composers: Map<String, Int>
    )

    private fun build(
        shown: Shown,
        fetched: Fetched,
        status: Status,
        dialogs: AgentDialogState,
        session: SessionState
    ): ConversationUiState {
        val list = shown.list
        val agent = agent(status.projects)
        val ask: AgentAsk? = agent?.takeIf { it.state == AgentState.NeedsYou }
            ?.let { dialogs.ask(target.terminal, it.id) }
            ?.let { ask ->
                ask.copy(
                    form = this.dialogs?.formAvailable == true,
                    input = this.dialogs?.inputAvailable == true,
                    amend = this.dialogs?.amendAvailable == true,
                    composing = status.composing[target.terminal]
                        ?.takeIf { it.answers(ask.read) }?.option?.key,
                    composer = target.terminal in status.composers
                )
            }
        val screen = agent?.takeIf { it.state == AgentState.NeedsYou && ask == null }
            ?.let { dialogs.screen(target.terminal, it.id) }
            .orEmpty()
        val live = agent?.state == AgentState.Working || agent?.state == AgentState.NeedsYou
        // What the agent asks before it starts, kept while the chat reads it.
        val start = dialogs.ask(target.terminal, "")
            ?.copy(
                form = this.dialogs?.formAvailable == true,
                input = this.dialogs?.inputAvailable == true,
                amend = this.dialogs?.amendAvailable == true
            )
        pace.read(list.items, live, status.settled)
        val working = pace.working
        val rows = drawnRows.keep(shown.rows(working))
        val newRow = shown.firstNew?.let { id -> rows.firstOrNull { it.holds(id) }?.id }
        return ConversationUiState(
            items = list.items,
            rows = rows,
            more = list.more,
            loadingEarlier = list.loadingEarlier,
            loaded = list.loaded,
            error = list.error,
            sending = list.stillSending,
            details = fetched.details,
            held = fetched.held,
            images = fetched.images,
            showsImages = conversations?.showsImages == true,
            links = shown.links,
            newRow = newRow,
            newEntry = shown.firstNew,
            reply = ConversationRow.lastReply(rows),
            readMark = readMark(shown, status.projects),
            plan = if (working) shown.plan else null,
            stopped = shown.stopped,
            compacted = shown.compacted,
            preview = if (working) shown.preview else null,
            paced = pace.live,
            liveTurn = if (working) list.items.lastOrNull { it.startsTurn }?.id else null,
            agent = agent,
            projectLabel = status.projects.projectLabel(target.project),
            ask = ask,
            start = start,
            screen = screen,
            heldUp = list.held,
            ahead = promptAhead.read(list.items, list.loaded, agent),
            pins = list.pins,
            placed = PlacedPin.place(list.pins.orEmpty(), rows, list.more, list.items.oldestAt),
            videos = fetched.videos,
            videosOff = list.videosOff,
            agentVideos = fetched.agentVideos,
            connected = !session.away
        ).let { if (it.start == null || it.readsStart) it else it.copy(start = null) }
    }

    val agentsShown: StateFlow<ConversationAgentsShown> = conversations?.state
        ?.map {
            ConversationAgentsShown(
                it.openAgents[target.terminal]?.id,
                target.terminal in it.foldedTrays
            )
        }
        ?.distinctUntilChanged()
        ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ConversationAgentsShown())
        ?: MutableStateFlow(ConversationAgentsShown())

    /** The Mac reads the agents Claude sends off, so their own chats open here. */
    val showsAgents: Boolean get() = conversations?.showsAgents == true

    fun openAgent(agent: OpenAgent?) {
        conversations?.openAgent(target.terminal, agent)
    }

    fun foldAgents(folded: Boolean) {
        conversations?.foldTray(target.terminal, folded)
    }

    private fun readMark(shown: Shown, projects: ProjectsState): SessionReadMark? =
        SessionReadMark.of(
            agent = projects.project(target.project)
                ?.let { finishedAgent(it, target.terminal, clock.millis()) },
            visit = shown.visit,
            list = shown.list,
            archives = this.projects?.canArchiveAgents == true
        )

    /** Marks the session's agent read, which reading it doesn't, or unread again. */
    fun markRead(read: Boolean) {
        if (read) {
            session?.markSessionRead(target.terminal, target.project)
        } else {
            session?.markSessionUnread(target.terminal, target.project)
        }
    }

    private fun agent(projects: ProjectsState): ProjectAgentRow? =
        projects.project(target.project)?.let { agentRow(it, target.terminal, clock.millis()) }

    fun canRewind(): Boolean = conversations?.canRewind("claude") == true

    /** Has Claude Code go back to before [plan]'s prompt; what went wrong, or null. */
    suspend fun rewind(plan: ConversationRewind.Plan, code: Boolean): String? {
        val conversations = conversations ?: return "lpm isn't connected to your Mac right now."
        val error = conversations.rewind(target.terminal, target.project, plan, code)
        // Gone back, Claude asks nothing, even before its status says so.
        if (error == null) dialogs?.forget(target.terminal)
        return error
    }

    fun takeCommand(): ChatCommand? = chatCommands?.take(target.terminal)

    suspend fun readStatus(): AgentStatusReply =
        chatCommands?.readStatus(target.terminal, target.project)
            ?: AgentStatusReply.Failed("lpm isn't connected to your Mac right now.")

    /** The screen came up: the Mac pushes the conversation while it shows. */
    fun watch() {
        conversations?.watch(target.terminal, target.project)
    }

    fun unwatch() {
        conversations?.unwatch(target.terminal)
    }

    private var visiting = false

    /** A screen shows the conversation: what came in since the last look is marked. */
    fun show() {
        if (visiting) return
        visiting = true
        conversations?.seen?.begin(target.terminal)
    }

    /** The screen went, other than to come straight back turned. */
    fun hide() {
        if (!visiting) return
        visiting = false
        conversations?.seen?.end(target.terminal)
    }

    override fun onCleared() {
        hide()
    }

    /** The reader has had the end on screen, up to [entry]. */
    fun markSeen(entry: String) {
        conversations?.seen?.mark(target.terminal, entry)
    }

    /** All a prompt says, once read: the list has only the start of a long one. */
    fun wholePrompt(held: Map<String, ConversationDetail.Parts>, item: ConversationItem): String? =
        ConversationStore.wholePrompt(held, target.terminal, item)

    /** The same, read first when it has to be; null when it couldn't be. */
    suspend fun readWholePrompt(item: ConversationItem): String? =
        conversations?.readWholePrompt(target.terminal, target.project, item)

    fun loadImage(item: String, index: Int) {
        conversations?.loadImage(target.terminal, target.project, item, index)
    }

    fun image(
        images: Map<String, ConversationImage>,
        item: String,
        index: Int
    ): ConversationImage? = images[ConversationStore.imageKey(target.terminal, item, index)]

    fun loadEarlier() {
        conversations?.loadEarlier(target.terminal, target.project)
    }

    /** Claude drops its wait for the plan's limit to reset on Esc, and stays at its prompt. */
    fun dontContinue() {
        session?.store<TerminalsStore>()?.input(target.terminal, "\u001b")
    }

    /** Puts away a prompt that didn't reach the agent. */
    fun dismissSending(id: String) {
        conversations?.dismissSending(target.terminal, id)
    }

    /** A prompt sent from here is on its way back out of Claude's queue. */
    val takingBack: StateFlow<Boolean> = takeBacks?.state
        ?.map { target.terminal in it.taking }
        ?.distinctUntilChanged()
        ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)
        ?: MutableStateFlow(false)

    fun canTakeBack(): Boolean = takeBacks?.available == true

    /** Takes [prompt], which Claude hasn't read yet, back; [onBack] gets its words. */
    fun takeBack(prompt: PendingPrompt, onBack: (String) -> Unit) {
        takeBacks?.takeBack(target.terminal, target.project, prompt.id, onBack)
    }

    /** The step the question card asks about, for its row to say it waits. */
    internal val asked: StateFlow<AskedStep> = askedSteps?.state
        ?.map { AskedStep(it.asked[target.terminal], it.answeredAt) }
        ?.distinctUntilChanged()
        ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AskedStep())
        ?: MutableStateFlow(AskedStep())

    fun noteAsked(step: String?) {
        askedSteps?.note(target.terminal, step)
    }

    fun forgetAsked() {
        askedSteps?.forget(target.terminal)
    }

    fun loadDetail(item: ConversationItem) {
        conversations?.loadDetail(target.terminal, target.project, item)
    }

    /** All of a call's parts, however long; with [show], its line draws them too. */
    suspend fun loadWhole(item: ConversationItem, show: Boolean): List<ConversationPart>? =
        conversations?.loadWhole(target.terminal, target.project, item, show)

    fun detail(
        details: Map<String, ConversationDetail>,
        held: Map<String, ConversationDetail.Parts>,
        item: ConversationItem
    ): ConversationDetail? = ConversationStore.detail(details, held, target.terminal, item)

    /** The agent's [status] once it's held a moment, or null as it changes. */
    fun settle(status: Boolean?) {
        settled.value = status
    }

    /** Ask what the agent asks before it starts while its chat reads it ([ConversationUiState.readsStart]). */
    suspend fun followStart() {
        dialogs?.followStart(target.project, target.terminal)
    }

    /** Ask for a waiting agent's question while the screen shows it waiting. */
    suspend fun followDialog(key: String) {
        dialogs?.follow(target.project, target.terminal, key)
    }

    /**
     * Words not sent yet stay beside a box ticked, go with Submit, and end with another
     * answer. [adding]: the own choice written in the card, where the message box has none.
     */
    fun pick(ask: AgentAsk, option: AgentDialogOption, adding: AskWords? = null) {
        val dialog = ask.read.dialog ?: return
        val submits = option.key == AgentDialogOption.SUBMIT_KEY
        val boxed = if (submits && adding == null) answers?.ownChoice(ask.read) else null
        if (boxed == BoxedWords.Held) return
        if (!submits && !option.toggles) answers?.clear(target.terminal)
        val cancels = option.chat || dialog.cancels(option)
        val words = adding ?: (boxed as? BoxedWords.Words)?.words
        dialogs?.pick(option, ask.read, words) { outcome ->
            if (cancels && outcome == WriteOutcome.Taken) answers?.handBack(ask.read)
        }
    }

    /** Writes the answer to [option] in the tab's message box; false when no box is there to take it. */
    fun answerInComposer(ask: AgentAsk, option: AgentDialogOption): Boolean =
        answers?.answerInComposer(ask.read, option) == true

    fun act(ask: AgentAsk, action: AgentFormAction) {
        dialogs?.act(action, ask.read) { outcome ->
            if (action == AgentFormAction.Cancel && outcome == WriteOutcome.Taken) {
                answers?.handBack(ask.read)
            }
        }
    }

    fun act(ask: AgentAsk, action: McpFormAction, first: McpFormAction?) {
        dialogs?.act(action, ask.read, first)
    }

    fun write(ask: AgentAsk, option: AgentDialogOption, text: String, approve: Boolean) {
        dialogs?.write(option, text, approve, ask.read)
    }
}

private const val RECENT_CHATS = 3
