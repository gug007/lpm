package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.session.MacSessions
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.launch

/** Pins a conversation's messages on its Mac, for every device. */
@HiltViewModel(assistedFactory = ConversationPinsViewModel.Factory::class)
class ConversationPinsViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationPinsViewModel
    }

    private val session = sessions[target.session]
    private val conversations = session?.store<ConversationStore>()

    internal val actions = ConversationPinActions(
        onPin = { id, at, text ->
            change { pin(target.terminal, target.project, id, at, text) }
        },
        onUnpin = { id -> change { unpin(target.terminal, target.project, id) } },
        loadBack = { id ->
            conversations?.loadBack(target.terminal, target.project, id) == true
        }
    )

    private fun change(run: suspend ConversationStore.() -> String?) {
        val conversations = conversations ?: return
        viewModelScope.launch { conversations.run()?.let { session?.alerts?.showError(it) } }
    }
}
