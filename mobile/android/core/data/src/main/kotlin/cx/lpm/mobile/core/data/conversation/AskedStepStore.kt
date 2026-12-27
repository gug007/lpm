package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** The step each terminal's question asks to approve, and when each was let go on, in ms. */
data class AskedSteps(
    val asked: Map<String, String> = emptyMap(),
    val answeredAt: Map<String, Long> = emptyMap()
)

/**
 * The step the question card on a terminal asks to approve, for its row to say it waits
 * rather than runs, and when each was let go on, as the transcript only has when it was
 * called (the desktop's store/askedStep.ts).
 */
class AskedStepStore(private val now: () -> Long = System::currentTimeMillis) : SessionStore {
    private val mutable = MutableStateFlow(AskedSteps())
    val state: StateFlow<AskedSteps> = mutable.asStateFlow()

    override fun wire(client: LpmClient) = Unit

    override fun reset() {
        mutable.value = AskedSteps()
    }

    /** The card on [terminal] asks about [step] now; null once it's answered. */
    fun note(terminal: String, step: String?) = mutable.update { s ->
        val before = s.asked[terminal]
        if (before == step) return@update s
        val answered = s.answeredAt.filterKeys { it != step && it != before }.toList() +
            listOfNotNull(before?.let { it to now() })
        AskedSteps(
            asked = if (step == null) s.asked - terminal else s.asked + (terminal to step),
            answeredAt = answered.takeLast(KEPT).toMap()
        )
    }

    /** The card is no longer drawn: nothing tells when its question is answered. */
    fun forget(terminal: String) = mutable.update { it.copy(asked = it.asked - terminal) }

    private companion object {
        const val KEPT = 20
    }
}
