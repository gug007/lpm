package cx.lpm.mobile.feature.projects.replies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.agentReplies
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.markReplyRead
import cx.lpm.mobile.core.data.projects.markReplyUnread
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.navigation.ReplyKey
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

data class ReplyUiState(
    /** Null once its agent was archived or its tab closed, or before the Mac is known. */
    val reply: AgentReply? = null,
    val loaded: Boolean = false,
    val canMarkRead: Boolean = false,
    val canMarkUnread: Boolean = false,
    /** What the Mac is, bare ("Mac", "PC"). */
    val macNoun: String = "Mac",
    /** What this device is ("phone", "tablet"). */
    val deviceNoun: String = "phone"
)

/**
 * One reply to read, or listen to, without opening its tab (iOS `ReplyScreen`). Reading
 * changes nothing: Mark as Read, or opening the tab, is what makes it read.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ReplyViewModel.Factory::class)
class ReplyViewModel @AssistedInject constructor(
    @Assisted val key: ReplyKey,
    private val sessions: MacSessions,
    private val clock: Clock,
    private val device: ThisDevice
) : ViewModel() {
    private val projects: ProjectsStore? get() = sessions[key.session]?.store()

    val uiState: StateFlow<ReplyUiState> = sessions.session(key.session)
        .flatMapLatest { s ->
            s?.let(::screenState) ?: flowOf(ReplyUiState(loaded = true, deviceNoun = device.noun))
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ReplyUiState())

    private fun screenState(s: MacSession): Flow<ReplyUiState> {
        val store: ProjectsStore = s.store()
        return combine(s.agentReplies(clock), store.state, s.link.views) { replies, p, view ->
            val reply = replies.firstOrNull {
                it.project == key.project &&
                    it.terminal == key.terminal
            }
            val archives = store.canArchiveAgents
            ReplyUiState(
                reply = reply,
                loaded = true,
                canMarkRead = reply?.canMarkRead(archives, p.keepFinishedAgents) == true,
                canMarkUnread = reply?.canMarkUnread(archives) == true,
                macNoun = view.noun,
                deviceNoun = device.noun
            )
        }
    }

    fun markRead() {
        uiState.value.reply?.let { projects?.markReplyRead(it) }
    }

    fun markUnread() {
        uiState.value.reply?.let { projects?.markReplyUnread(it) }
    }

    @AssistedFactory
    interface Factory {
        fun create(key: ReplyKey): ReplyViewModel
    }
}
