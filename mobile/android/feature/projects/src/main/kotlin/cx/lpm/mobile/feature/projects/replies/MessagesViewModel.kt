package cx.lpm.mobile.feature.projects.replies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.AgentRepliesStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.canMarkAgentSeen
import cx.lpm.mobile.core.data.projects.canMarkAgentUnread
import cx.lpm.mobile.core.data.projects.markAgentSeen
import cx.lpm.mobile.core.data.projects.markAgentUnread
import cx.lpm.mobile.core.data.projects.markRepliesRead
import cx.lpm.mobile.core.data.projects.marksAgentsSeen
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.navigation.MessagesKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class MessagesUiState(
    val unread: List<AgentReply> = emptyList(),
    val read: List<AgentReply> = emptyList(),
    /** The Mac lists seen agents, so a read reply can go back to unread. */
    val archives: Boolean = false,
    /** It keeps them listed once seen: Mark as Read, its footer and Mark All Read show. */
    val marksSeen: Boolean = false,
    /** What the Mac is, bare ("Mac", "PC"). */
    val macNoun: String = "Mac"
) {
    val empty: Boolean get() = unread.isEmpty() && read.isEmpty()

    fun canMarkRead(reply: AgentReply): Boolean = canMarkAgentSeen(reply.row, marksSeen)

    fun canMarkUnread(reply: AgentReply): Boolean = canMarkAgentUnread(reply.row, archives)

    /** Whether its swipe and long press offer Mark as Read, or Mark as Unread once read. */
    fun canToggleRead(reply: AgentReply): Boolean =
        if (reply.unread) canMarkRead(reply) else canMarkUnread(reply)
}

/**
 * Messages (iOS `MessagesScreen`): every reply this Mac's agents left, unread first,
 * each opening to read. Marking one read is the agent's seen state, the same as
 * opening its tab: it goes gray in its project and on the Mac too.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = MessagesViewModel.Factory::class)
class MessagesViewModel @AssistedInject constructor(
    @Assisted val key: MessagesKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val projects: ProjectsStore? get() = sessions[key.session]?.store()

    val uiState: StateFlow<MessagesUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::screenState) ?: flowOf(MessagesUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), MessagesUiState())

    private fun screenState(s: MacSession): Flow<MessagesUiState> {
        val store: ProjectsStore = s.store()
        return combine(
            s.store<AgentRepliesStore>().replies,
            store.state.map { it.keepFinishedAgents }.distinctUntilChanged(),
            s.link.views.map { it.noun }.distinctUntilChanged()
        ) { replies, _, noun ->
            MessagesUiState(
                unread = replies.filter { it.unread },
                read = replies.filterNot { it.unread },
                archives = store.canArchiveAgents,
                marksSeen = store.marksAgentsSeen,
                macNoun = noun
            )
        }
    }

    fun markRead(reply: AgentReply) {
        projects?.markAgentSeen(reply.row, reply.project)
    }

    fun markUnread(reply: AgentReply) {
        projects?.markAgentUnread(reply.row, reply.project)
    }

    fun markAllRead() {
        projects?.markRepliesRead(uiState.value.unread)
    }

    @AssistedFactory
    interface Factory {
        fun create(key: MessagesKey): MessagesViewModel
    }
}
