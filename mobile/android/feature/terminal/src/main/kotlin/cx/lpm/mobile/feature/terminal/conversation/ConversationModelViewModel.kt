package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.ChatModelState
import cx.lpm.mobile.core.data.conversation.ChatModelStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ChatModel
import cx.lpm.mobile.core.model.ChatModelChoice
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class ConversationModelUiState(
    /** What the tab's agent runs on; null while the Mac hasn't said, or can't. */
    val running: ChatModel? = null,
    val switching: Boolean = false
)

/** The model a chat's agent runs on, and switching it (iOS `ConversationModelMenu`). */
@HiltViewModel(assistedFactory = ConversationModelViewModel.Factory::class)
class ConversationModelViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationModelViewModel
    }

    private val session = sessions[target.session]
    private val models = session?.store<ChatModelStore>()

    val uiState: StateFlow<ConversationModelUiState> =
        (models?.state ?: flowOf(ChatModelState())).map {
            ConversationModelUiState(it.known[target.terminal], target.terminal in it.switching)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ConversationModelUiState())

    suspend fun look() {
        models?.look(target.terminal, target.project)
    }

    fun pickModel(model: String) = pick(model = model)

    fun pickLevel(effort: String) = pick(effort = effort)

    private fun pick(model: String = "", effort: String = "") {
        val session = session ?: return
        val models = models ?: return
        val mac = session.state.value.activeMacId
        // A switch can outlast the chat it was picked in, and still says how it went.
        session.scope.launch {
            val error = models.pick(target.terminal, target.project, model, effort)
            if (error == null || session.state.value.activeMacId != mac) return@launch
            session.alerts.showError(error)
            models.look(target.terminal, target.project)
        }
    }
}

/**
 * What the chat of [target] runs on, for its "…" menu, kept current while [shown] and the
 * link is [ready]; null until the Mac says.
 */
@Composable
internal fun chatModelChoice(
    target: ConversationTarget,
    shown: Boolean,
    ready: Boolean,
    agent: AgentState?,
    onPick: () -> Unit,
    viewModel: ConversationModelViewModel = conversationModelViewModel(target)
): ChatModelChoice? {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(viewModel, shown, ready, agent) { if (shown && ready) viewModel.look() }
    val running = state.running?.takeIf { shown } ?: return null
    return ChatModelChoice(
        running = running,
        switching = state.switching,
        enabled = ready && !state.switching && running.canSwitch(agent),
        onPickModel = {
            onPick()
            viewModel.pickModel(it)
        },
        onPickLevel = {
            onPick()
            viewModel.pickLevel(it)
        }
    )
}

@Composable
private fun conversationModelViewModel(target: ConversationTarget): ConversationModelViewModel =
    hiltViewModel<ConversationModelViewModel, ConversationModelViewModel.Factory>(
        key = "model:${target.session}:${target.terminal}",
        creationCallback = { it.create(target) }
    )
