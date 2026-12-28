package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.UndoTurnState
import cx.lpm.mobile.core.data.conversation.UndoTurnStore
import cx.lpm.mobile.core.data.conversation.UndoableTurns
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.model.UndoTurnAsk
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** Undoing the turns of a tab's agent: the tab's side of [UndoTurnStore] (iOS `AppModel+UndoTurn`). */
@HiltViewModel(assistedFactory = UndoTurnViewModel.Factory::class)
class UndoTurnViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): UndoTurnViewModel
    }

    private val store =
        sessions[target.session]?.stores?.filterIsInstance<UndoTurnStore>()?.singleOrNull()

    val state: StateFlow<UndoTurnState> = store?.state ?: MutableStateFlow(UndoTurnState())

    /** The tab's undo is asking the Mac what it would do. */
    val checking: StateFlow<Boolean> = state.map { target.terminal in it.checking }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    fun canUndoTurn(): Boolean = store?.canUndoTurn == true

    fun canUndoFile(): Boolean = store?.canUndoFile == true

    /** A finished turn's undo tapped; [held] while the agent works, which says to wait. */
    fun undo(undo: TurnUndo, held: Boolean) {
        if (held) {
            store?.hold(target.terminal)
        } else {
            start(undo.checkpoint, undo.prompt, paths = undo.paths)
        }
    }

    /** The same for what it did to [file] alone. */
    fun undoFile(undo: TurnUndo, file: UndoTarget.File, held: Boolean) {
        if (held) store?.hold(target.terminal) else start(undo.checkpoint, undo.prompt, file)
    }

    /**
     * Asks what undoing the turn from [checkpoint] would do, or its [file], then the reader;
     * [paths], the files its edits name.
     */
    fun start(
        checkpoint: String,
        prompt: String? = null,
        file: UndoTarget.File? = null,
        paths: List<String> = emptyList()
    ) {
        store?.start(UndoTarget(target.project, target.terminal, checkpoint, prompt, file, paths))
    }

    fun answer(ask: UndoTurnAsk, go: Boolean) {
        store?.answer(ask, go)
    }

    fun bringBack(undo: String) {
        store?.bringBack(target.terminal, undo)
    }

    fun dismiss(id: Long) {
        store?.dismiss(id)
    }

    suspend fun turns(): UndoableTurns =
        store?.turns(target.terminal) ?: UndoableTurns(null, DISCONNECTED)

    fun promptUnread() {
        store?.promptUnread(target.terminal)
    }

    fun commandUnread() {
        store?.commandUnread(target.terminal)
    }

    /**
     * A rewind's plan with what lpm puts back, its checkpoint kept only when that's every file
     * it names.
     */
    suspend fun withLpmFiles(plan: ConversationRewind.Plan): ConversationRewind.Plan =
        store?.withLpmFiles(plan) ?: plan.copy(checkpoint = null)

    private companion object {
        const val DISCONNECTED = "lpm isn't connected to your Mac right now."
    }
}

@Composable
internal fun undoTurnViewModel(target: ConversationTarget): UndoTurnViewModel =
    hiltViewModel<UndoTurnViewModel, UndoTurnViewModel.Factory>(
        key = "undo-turn:${target.session}:${target.terminal}",
        creationCallback = { it.create(target) }
    )
