package cx.lpm.mobile.wear.talk

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.watch.TalkRecent
import cx.lpm.mobile.core.watch.WatchAnswer
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPlan
import cx.lpm.mobile.core.watch.WatchReply
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.data.PhoneLink
import cx.lpm.mobile.wear.data.WatchRecentsStore
import cx.lpm.mobile.wear.ui.Feedback
import cx.lpm.mobile.wear.ui.next
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class TalkUiState(
    val plan: WatchPlan? = null,
    /** What the Mac answered a question with, in place of a plan. */
    val answer: WatchAnswer? = null,
    val busy: Boolean = false,
    val problem: String? = null,
    val recents: List<TalkRecent> = emptyList(),
    /** The plan ran: Talk is done. */
    val ran: Boolean = false,
    val feedback: Feedback? = null
)

/**
 * Talk on the watch (iOS `TalkView`): say what should happen, or tap a recent sentence,
 * see the plan the Mac made of it, choose what it lacks, and approve it. Nothing runs
 * before that, and it runs exactly what's shown. A question ("is the agent done?")
 * comes back answered.
 */
@HiltViewModel
class TalkViewModel @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val phone: PhoneLink,
    private val recents: WatchRecentsStore
) : ViewModel() {
    private val mutable = MutableStateFlow(TalkUiState(recents = recents.talks))
    val uiState: StateFlow<TalkUiState> = mutable.asStateFlow()
    private var said = ""

    fun makePlan(words: String) {
        val sentence = words.trim()
        if (sentence.isEmpty() || mutable.value.busy) return
        said = sentence
        ask { phone.plan(sentence) }
    }

    fun choose(option: WatchOption) {
        val plan = mutable.value.plan ?: return
        ask { phone.pick(plan, option) }
    }

    fun run() {
        val plan = mutable.value.plan ?: return
        if (!plan.canRun || mutable.value.busy) return
        mutable.update { it.copy(busy = true, problem = null) }
        viewModelScope.launch {
            val error = phone.run(plan).error
            if (error == null) recents.noteTalk(said, plan.icon)
            mutable.update {
                val feedback = it.feedback.next(success = error == null)
                if (error == null) {
                    it.copy(busy = false, ran = true, recents = recents.talks, feedback = feedback)
                } else {
                    it.copy(busy = false, problem = error, feedback = feedback)
                }
            }
        }
    }

    fun sayItDifferently() {
        mutable.update { it.copy(plan = null, problem = null) }
    }

    private fun ask(request: suspend () -> WatchReply) {
        mutable.update { it.copy(busy = true, problem = null) }
        viewModelScope.launch {
            val reply = request()
            reply.answer?.let { recents.noteTalk(said, ANSWER_ICON) }
            mutable.update {
                val plan = reply.plan
                val answer = reply.answer
                if (answer != null) {
                    it.copy(busy = false, answer = answer, recents = recents.talks)
                } else if (plan != null) {
                    it.copy(busy = false, plan = plan)
                } else {
                    val why = reply.error ?: context.getString(R.string.wear_talk_refused)
                    it.copy(busy = false, problem = why, feedback = it.feedback.next(false))
                }
            }
        }
    }
}

/** An answered question among Talk's recents, as iOS `TalkAnswerCard.icon` marks it. */
const val ANSWER_ICON = "questionmark.bubble"
