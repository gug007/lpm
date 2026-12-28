package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.ConversationList
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.conversationKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** What an agent's own chat shows: its entries and what its rows fetched. */
internal data class AgentChatState(
    val list: ConversationList = ConversationList(),
    val details: Map<String, ConversationDetail> = emptyMap(),
    val held: Map<String, ConversationDetail.Parts> = emptyMap(),
    val images: Map<String, ConversationImage> = emptyMap()
)

/**
 * The own conversation of an agent the tab's Claude sent off, by the call that sent it:
 * followed while its chat shows over the tab's.
 */
@HiltViewModel(assistedFactory = AgentChatViewModel.Factory::class)
internal class AgentChatViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    @Assisted agent: String,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget, agent: String): AgentChatViewModel
    }

    private val conversations = sessions[target.session]?.store<ConversationStore>()
    private val key = conversationKey(target.terminal, agent)

    val state: StateFlow<AgentChatState> = conversations?.state
        ?.map {
            AgentChatState(it.lists[key] ?: ConversationList(), it.details, it.held, it.images)
        }
        ?.distinctUntilChanged()
        ?.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AgentChatState())
        ?: MutableStateFlow(AgentChatState())

    val showsImages: Boolean get() = conversations?.showsImages == true

    fun watch() {
        conversations?.watch(key, target.project)
    }

    fun unwatch() {
        conversations?.unwatch(key)
    }

    fun loadEarlier() {
        conversations?.loadEarlier(key, target.project)
    }

    fun loadDetail(item: ConversationItem) {
        conversations?.loadDetail(key, target.project, item)
    }

    /** All of a call's parts, however long; with [show], its line draws them too. */
    suspend fun loadWhole(item: ConversationItem, show: Boolean): List<ConversationPart>? =
        conversations?.loadWhole(key, target.project, item, show)

    fun detail(state: AgentChatState, item: ConversationItem): ConversationDetail? =
        ConversationStore.detail(state.details, state.held, key, item)

    /** All a prompt says, once read: the list has only the start of a long one. */
    fun wholePrompt(state: AgentChatState, item: ConversationItem): String? =
        ConversationStore.wholePrompt(state.held, key, item)

    /** The same, read first when it has to be; null when it couldn't be. */
    suspend fun readWholePrompt(item: ConversationItem): String? =
        conversations?.readWholePrompt(key, target.project, item)

    fun loadImage(item: String, index: Int) {
        conversations?.loadImage(key, target.project, item, index)
    }

    fun image(state: AgentChatState, item: String, index: Int): ConversationImage? =
        state.images[ConversationStore.imageKey(key, item, index)]
}
