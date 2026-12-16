package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentModeOption
import cx.lpm.mobile.core.model.ConversationMode
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class ConversationModeUiState(
    /** The mode the tab's agent is in; null while the Mac can't tell. */
    val mode: ConversationMode? = null,
    val switching: Boolean = false
)

/** The mode a chat's agent is in, and switching it (iOS `ConversationModeMenu`). */
@HiltViewModel(assistedFactory = ConversationModeViewModel.Factory::class)
class ConversationModeViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationModeViewModel
    }

    private val session = sessions[target.session]
    private val conversations = session?.store<ConversationStore>()
    private val switching = MutableStateFlow(false)

    val uiState: StateFlow<ConversationModeUiState> = combine(
        conversations?.state?.map { it.lists[target.terminal]?.mode }?.distinctUntilChanged()
            ?: flowOf(null),
        switching,
        ::ConversationModeUiState
    ).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ConversationModeUiState())

    /** The Mac switches Claude on its own screen, so it's shown as it was until that says so. */
    fun pick(choice: AgentModeOption) {
        val session = session ?: return
        val conversations = conversations ?: return
        if (choice == uiState.value.mode?.now || !switching.compareAndSet(false, true)) return
        viewModelScope.launch {
            conversations.setMode(target.terminal, target.project, choice.value)
                ?.let { session.alerts.showError(it) }
            switching.value = false
        }
    }
}

@Composable
internal fun conversationModeViewModel(target: ConversationTarget): ConversationModeViewModel =
    hiltViewModel<ConversationModeViewModel, ConversationModeViewModel.Factory>(
        key = "mode:${target.session}:${target.terminal}",
        creationCallback = { it.create(target) }
    )
