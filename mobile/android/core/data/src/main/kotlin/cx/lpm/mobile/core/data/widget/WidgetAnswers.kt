package cx.lpm.mobile.core.data.widget

import cx.lpm.mobile.core.data.push.AgentAnswers
import cx.lpm.mobile.core.data.push.AnswerOutcome
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.offers
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Sends an option pressed on the Agents widget the way a notification's button goes, and
 * says on the widget how it went. Only what the widget still shows can be answered, so an
 * intent from anywhere else answers nothing.
 */
@Singleton
class WidgetAnswers @Inject constructor(
    private val answers: AgentAnswers,
    private val store: AgentWidgetStore,
    private val surface: AgentWidgetSurface
) {
    private val mutableSending = MutableStateFlow<AgentWidgetAnswer?>(null)

    /** The answer on its way to its Mac. */
    val sending: StateFlow<AgentWidgetAnswer?> = mutableSending.asStateFlow()

    /** Null for an answer the widget doesn't show, or while another is on its way. */
    suspend fun send(answer: AgentWidgetAnswer): AgentWidgetAnswer.Outcome? {
        if (!store.macs.value.offers(answer) || !mutableSending.compareAndSet(null, answer)) {
            return null
        }
        surface.refresh()
        try {
            val outcome = answers.send(answer.toAgentAnswer()).forWidget
            store.answered(answer, outcome)
            return outcome
        } finally {
            mutableSending.value = null
            surface.refresh()
        }
    }
}

/** How an answer went, as the Agents widget's row says it. */
val AnswerOutcome.forWidget: AgentWidgetAnswer.Outcome
    get() = when (this) {
        AnswerOutcome.Sent -> AgentWidgetAnswer.Outcome.Sent

        is AnswerOutcome.Refused -> AgentWidgetAnswer.Outcome.Refused(error)

        is AnswerOutcome.Unreachable ->
            AgentWidgetAnswer.Outcome.Unreachable("Couldn't reach ${macName ?: "your Mac"}.")

        AnswerOutcome.UnknownMac -> AgentWidgetAnswer.Outcome.Unreachable(
            "This Mac isn't on this phone any more."
        )
    }
