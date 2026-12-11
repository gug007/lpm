package cx.lpm.mobile.feature.projects.replies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.mac.LastAnswers
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.projects.AgentRepliesStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.canMarkAgentSeen
import cx.lpm.mobile.core.data.projects.canMarkAgentUnread
import cx.lpm.mobile.core.data.projects.markAgentSeen
import cx.lpm.mobile.core.data.projects.markAgentUnread
import cx.lpm.mobile.core.data.projects.marksAgentsSeen
import cx.lpm.mobile.core.data.session.MacFileBytes
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.AgentTabsStore
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ReplyShown
import cx.lpm.mobile.core.navigation.ReplyKey
import cx.lpm.mobile.core.ui.media.ConversationMediaPictures
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

private val NO_MEDIA = ConversationMedia.Placed(emptyList(), emptyList())

data class ReplyUiState(
    /** Null before the Mac is known. */
    val shown: ReplyShown? = null,
    /** The Mac lists seen agents, so a read reply can go back to unread. */
    val archives: Boolean = false,
    /** It keeps them listed once seen, so a reply can be marked read. */
    val marksSeen: Boolean = false,
    /** What the Mac is, bare ("Mac", "PC"). */
    val macNoun: String = "Mac",
    /** What this device is ("phone", "tablet"). */
    val deviceNoun: String = "phone",
    /** The Mac is connected, so what the answer names can be asked for. */
    val ready: Boolean = false,
    /** The pictures and videos the answer names, once the Mac has said, as the chat places them. */
    val media: ConversationMedia.Placed = NO_MEDIA
) {
    val reply: AgentReply? get() = (shown as? ReplyShown.Reply)?.reply

    /** What came after [reply], whose agent may have gone on from it. */
    val since: ReplyShown.Since
        get() = (shown as? ReplyShown.Reply)?.since ?: ReplyShown.Since.Nothing

    val canMarkRead: Boolean get() = reply?.let { canMarkAgentSeen(it.row, marksSeen) } == true

    val canMarkUnread: Boolean get() = reply?.let { canMarkAgentUnread(it.row, archives) } == true
}

/**
 * One reply to read, or listen to, without opening its tab (iOS `ReplyScreen`). Reading
 * changes nothing: Mark as Read, or opening the tab, is what makes it read.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ReplyViewModel.Factory::class)
class ReplyViewModel @AssistedInject constructor(
    @Assisted val key: ReplyKey,
    private val sessions: MacSessions,
    private val device: ThisDevice
) : ViewModel() {
    private val projects: ProjectsStore? get() = sessions[key.session]?.store()

    /** The pictures and videos' stills the answer names, fetched as they show. */
    val pictures = ConversationMediaPictures(
        sessions[key.session]?.stores?.filterIsInstance<MacFileBytes>()?.firstOrNull(),
        viewModelScope,
        key.project
    )

    /** The reply being read, which its agent may have gone on from. */
    private val kept = MutableStateFlow<AgentReply?>(null)

    private val media = MutableStateFlow<Matched?>(null)
    private var asking: Job? = null

    val uiState: StateFlow<ReplyUiState> = sessions.session(key.session)
        .flatMapLatest { s ->
            s?.let(::screenState) ?: flowOf(ReplyUiState(ReplyShown.Gone, deviceNoun = device.noun))
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ReplyUiState())

    private fun screenState(s: MacSession): Flow<ReplyUiState> {
        val store: ProjectsStore = s.store()
        return combine(
            shown(s),
            store.state.map { it.keepFinishedAgents }.distinctUntilChanged(),
            s.link.views.map { it.noun }.distinctUntilChanged(),
            media,
            s.state.map { it.isReady }.distinctUntilChanged()
        ) { shown, _, noun, media, ready ->
            ReplyUiState(
                shown = shown,
                ready = ready,
                archives = store.canArchiveAgents,
                marksSeen = store.marksAgentsSeen,
                macNoun = noun,
                deviceNoun = device.noun,
                media =
                    media?.takeIf { it.text == (shown as? ReplyShown.Reply)?.reply?.text }?.placed
                        ?: NO_MEDIA
            )
        }
    }

    private fun shown(s: MacSession): Flow<ReplyShown> =
        combine(s.store<AgentRepliesStore>().current(key.project, key.terminal), kept) {
                now,
                kept
            ->
            ReplyShown.of(now, kept)
        }
            .onEach { if (it is ReplyShown.Reply) kept.value = it.reply }
            .distinctUntilChanged()

    /** The reader asks for the reply that came after the one they read. */
    fun show(reply: AgentReply) {
        kept.value = reply
    }

    /**
     * The answer's words show: ask its tab for the pictures and videos they name, which
     * the phone doesn't keep. The newest answer is this reply's while its words match.
     */
    fun loadMedia(text: String) {
        if (media.value?.text == text) return
        asking?.cancel()
        asking = viewModelScope.launch {
            val answer = sessions[key.session]?.store<AgentTabsStore>()
                ?.newestAnswer(key.terminal, key.project)
            if (answer != null && LastAnswers.kept(answer.text) == text) {
                media.value = Matched(text, ConversationMedia.placed(answer.media))
            }
        }
    }

    fun markRead() {
        uiState.value.reply?.let { projects?.markAgentSeen(it.row, it.project) }
    }

    fun markUnread() {
        uiState.value.reply?.let { projects?.markAgentUnread(it.row, it.project) }
    }

    @AssistedFactory
    interface Factory {
        fun create(key: ReplyKey): ReplyViewModel
    }

    private data class Matched(val text: String, val placed: ConversationMedia.Placed)
}
