package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.ConversationList
import cx.lpm.mobile.core.data.conversation.ConversationSeen
import cx.lpm.mobile.core.data.conversation.ConversationState
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.firstNew
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.livePlan
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.ask
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** The terminal whose conversation is shown. */
data class ConversationTarget(val terminal: String, val project: String, val session: SessionKey)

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

    val uiState: StateFlow<ConversationUiState> =
        if (session == null || conversations == null || dialogs == null || projects == null) {
            MutableStateFlow(ConversationUiState(connected = false))
        } else {
            combine(
                combine(conversations.state, conversations.seen.visits, ::shown)
                    .distinctUntilChanged(),
                conversations.state.map(::fetched).distinctUntilChanged(),
                projects.state,
                dialogs.state,
                session.state,
                ::build
            )
                .stateIn(
                    viewModelScope,
                    SharingStarted.WhileSubscribed(5_000),
                    build(
                        shown(conversations.state.value, conversations.seen.visits.value),
                        fetched(conversations.state.value),
                        projects.state.value,
                        dialogs.state.value,
                        session.state.value
                    )
                )
        }

    /**
     * This tab's conversation; its rows are folded again only when it changes, not
     * when a call's detail or an image comes in.
     */
    private data class Shown(val list: ConversationList, val visit: ConversationSeen.Visit?) {
        val firstNew by lazy { visit?.firstNew(list.items) }
        private val finished by lazy { ConversationRow.rows(list.items, splitAt = firstNew) }
        private val going by lazy {
            ConversationRow.rows(list.items, live = true, splitAt = firstNew)
        }
        val links by lazy { ConversationFileLinks(list.items) }
        val plan by lazy { ConversationRow.livePlan(list.items) }

        fun rows(live: Boolean): List<ConversationRow> = if (live) going else finished
    }

    private fun shown(
        conversations: ConversationState,
        visits: Map<String, ConversationSeen.Visit>
    ) = Shown(
        list = conversations.lists[target.terminal] ?: ConversationList(),
        visit = visits[target.terminal]
    )

    /** What rows asked the Mac for: opened calls and prompts' images. */
    private data class Fetched(
        val details: Map<String, ConversationDetail>,
        val images: Map<String, ConversationImage>
    )

    private fun fetched(conversations: ConversationState) =
        Fetched(conversations.details, conversations.images)

    private fun build(
        shown: Shown,
        fetched: Fetched,
        projects: ProjectsState,
        dialogs: AgentDialogState,
        session: SessionState
    ): ConversationUiState {
        val list = shown.list
        val agent = agent(projects)
        val ask: AgentAsk? = agent?.takeIf { it.state == AgentState.NeedsYou }
            ?.let { dialogs.ask(target.terminal, it.id) }
        val live = agent?.state == AgentState.Working || agent?.state == AgentState.NeedsYou
        val rows = shown.rows(live)
        val newRow = shown.firstNew?.let { id -> rows.firstOrNull { it.holds(id) }?.id }
        return ConversationUiState(
            items = list.items,
            rows = rows,
            more = list.more,
            loadingEarlier = list.loadingEarlier,
            loaded = list.loaded,
            error = list.error,
            sending = list.sending,
            details = fetched.details,
            images = fetched.images,
            showsImages = conversations?.showsImages == true,
            links = shown.links,
            newRow = newRow,
            plan = if (live) shown.plan else null,
            agent = agent,
            ask = ask,
            connected = !session.away
        )
    }

    private fun agent(projects: ProjectsState): ProjectAgentRow? =
        projects.project(target.project)?.let { agentRow(it, target.terminal, clock.millis()) }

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

    fun loadDetail(item: ConversationItem) {
        conversations?.loadDetail(target.terminal, target.project, item)
    }

    fun detail(
        details: Map<String, ConversationDetail>,
        item: ConversationItem
    ): ConversationDetail? = details[ConversationStore.detailKey(target.terminal, item)]

    /** Ask for a waiting agent's question while the screen shows it waiting. */
    suspend fun followDialog(key: String) {
        dialogs?.follow(target.project, target.terminal, key)
    }

    fun pick(ask: AgentAsk, option: AgentDialogOption) {
        dialogs?.pick(option, ask.read)
    }
}
