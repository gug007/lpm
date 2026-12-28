package cx.lpm.mobile.wear.answer

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.data.AnswerOutcome
import cx.lpm.mobile.wear.data.PhoneLink
import cx.lpm.mobile.wear.ui.Feedback
import cx.lpm.mobile.wear.ui.next
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AnswerUiState(
    /** The button whose press is on its way. */
    val pressed: String? = null,
    /** Why the last press didn't go through, while its buttons still answer. */
    val problem: String? = null,
    /** Sent, or not sent with nothing left to press. */
    val done: AnswerOutcome? = null,
    val feedback: Feedback? = null
)

/**
 * A press on a notification's button, which goes to the Mac through the phone (iOS
 * `AnswerView.press`); a written one answers on its own screen.
 */
@HiltViewModel
class AnswerViewModel @Inject constructor(private val phone: PhoneLink) : ViewModel() {
    private val mutable = MutableStateFlow(AnswerUiState())
    val uiState: StateFlow<AnswerUiState> = mutable.asStateFlow()

    /** What the phone lists by now, which may ask something else than the item opened. */
    val glance: StateFlow<WatchGlance?> get() = phone.glance

    fun press(item: WatchItem, button: WatchButton) {
        if (mutable.value.pressed != null) return
        mutable.update { it.copy(pressed = button.id, problem = null) }
        viewModelScope.launch {
            val outcome = phone.answer(item, button, text = null)
            mutable.update {
                val feedback = it.feedback.next(success = outcome == AnswerOutcome.Sent)
                when (outcome) {
                    is AnswerOutcome.Retry ->
                        it.copy(pressed = null, problem = outcome.reason, feedback = feedback)

                    else -> it.copy(pressed = null, done = outcome, feedback = feedback)
                }
            }
        }
    }
}
