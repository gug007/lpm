package cx.lpm.mobile.feature.projects.replies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.agentReplies
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.markRepliesRead
import cx.lpm.mobile.core.data.projects.markReplyRead
import cx.lpm.mobile.core.data.projects.markReplyUnread
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.navigation.MessagesKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class MessagesUiState(
    val unread: List<AgentReply> = emptyList(),
    val read: List<AgentReply> = emptyList(),
    /** The Mac lists seen agents, so replies can be marked read or unread. */
    val archives: Boolean = false,
    /** It keeps finished agents listed once seen, so marking one read keeps it here. */
    val keepsFinished: Boolean = false,
    /** What the Mac is, bare ("Mac", "PC"). */
    val macNoun: String = "Mac"
) {
    val empty: Boolean get() = unread.isEmpty() && read.isEmpty()

    /** Mark as Read, its footer and Mark All Read show. */
    val marks: Boolean get() = archives && keepsFinished

    fun canMarkRead(reply: AgentReply): Boolean = reply.canMarkRead(archives, keepsFinished)

    fun canMarkUnread(reply: AgentReply): Boolean = reply.canMarkUnread(archives)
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
    private val sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    private val projects: ProjectsStore? get() = sessions[key.session]?.store()

    val uiState: StateFlow<MessagesUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::screenState) ?: flowOf(MessagesUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), MessagesUiState())

    private fun screenState(s: MacSession): Flow<MessagesUiState> {
        val store: ProjectsStore = s.store()
        return combine(s.agentReplies(clock), store.state, s.link.views) { replies, p, view ->
            MessagesUiState(
                unread = replies.filter { it.unread },
                read = replies.filterNot { it.unread },
                archives = store.canArchiveAgents,
                keepsFinished = p.keepFinishedAgents,
                macNoun = view.noun
            )
        }
    }

    fun markRead(reply: AgentReply) {
        projects?.markReplyRead(reply)
    }

    fun markUnread(reply: AgentReply) {
        projects?.markReplyUnread(reply)
    }

    /** Mark every unread reply read; false when there was none to mark. */
    fun markAllRead(): Boolean = projects?.markRepliesRead(uiState.value.unread) == true

    @AssistedFactory
    interface Factory {
        fun create(key: MessagesKey): MessagesViewModel
    }
}
