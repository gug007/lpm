package cx.lpm.mobile.wear.written

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchChip
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.chips
import cx.lpm.mobile.wear.data.AnswerOutcome
import cx.lpm.mobile.wear.data.PhoneLink
import cx.lpm.mobile.wear.data.WatchRecentsStore
import cx.lpm.mobile.wear.ui.Feedback
import cx.lpm.mobile.wear.ui.next
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class WrittenAnswerUiState(
    /** Your own recent answers, then the button's suggestions. */
    val chips: List<WatchChip> = emptyList(),
    val sending: Boolean = false,
    val problem: String? = null,
    val done: AnswerOutcome? = null,
    val feedback: Feedback? = null
)

/**
 * Words for a button that takes them ("Reply", "Tell Claude…"): said, scribbled or typed,
 * or a chip in a tap (iOS `WrittenAnswerView`). Words that went through are kept as a
 * recent answer for that kind of item.
 */
@HiltViewModel(assistedFactory = WrittenAnswerViewModel.Factory::class)
class WrittenAnswerViewModel @AssistedInject constructor(
    @Assisted private val item: WatchItem,
    @Assisted private val button: WatchButton,
    private val phone: PhoneLink,
    private val recents: WatchRecentsStore
) : ViewModel() {
    private val mutable = MutableStateFlow(
        WrittenAnswerUiState(chips = chips(button, recents.answers(item.kind)))
    )
    val uiState: StateFlow<WrittenAnswerUiState> = mutable.asStateFlow()

    fun send(words: String) {
        val said = words.trim()
        if (said.isEmpty() || mutable.value.sending) return
        mutable.update { it.copy(sending = true, problem = null) }
        viewModelScope.launch {
            val outcome = phone.answer(item, button, said)
            if (outcome == AnswerOutcome.Sent) recents.noteAnswer(said, item.kind)
            mutable.update {
                val feedback = it.feedback.next(success = outcome == AnswerOutcome.Sent)
                when (outcome) {
                    is AnswerOutcome.Retry ->
                        it.copy(sending = false, problem = outcome.reason, feedback = feedback)

                    else -> it.copy(sending = false, done = outcome, feedback = feedback)
                }
            }
        }
    }

    @AssistedFactory
    interface Factory {
        fun create(item: WatchItem, button: WatchButton): WrittenAnswerViewModel
    }
}
