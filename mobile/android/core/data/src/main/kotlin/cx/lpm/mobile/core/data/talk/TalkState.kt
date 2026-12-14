package cx.lpm.mobile.core.data.talk

import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkTab
import cx.lpm.mobile.core.model.trimmingWhitespace

sealed interface TalkPhase {
    data object Ask : TalkPhase

    data object Planning : TalkPhase

    data object Plan : TalkPhase

    /** A question answered, with nothing to approve. */
    data object Answer : TalkPhase

    data class Failed(val unsupported: Boolean, val message: String) : TalkPhase
}

/** The plan a change is being said to, kept as it was until the changed one comes. */
data class TalkBase(
    val text: String,
    val plan: TalkPlan,
    val candidates: List<String>,
    val tabs: List<TalkTab>
)

data class TalkState(
    /** The live Mac turns a sentence into a plan and runs it. */
    val available: Boolean = false,
    /** The live Mac changes a plan by what's said to it ("talkChange"). */
    val changeable: Boolean = false,
    /**
     * The sheet is up. Shut by Cancel, by a swipe down or by a run the Mac took, and
     * either way a reply still on its way is dropped.
     */
    val open: Boolean = false,
    val phase: TalkPhase = TalkPhase.Ask,
    /** The sentence, or while [base] is set, the change being said to it. */
    val text: String = "",
    val plan: TalkPlan? = null,
    /** The projects the sentence could mean, when the plan names none. */
    val candidates: List<String> = emptyList(),
    /** The agents' tabs open on the Mac, which a send plan may be changed to. */
    val tabs: List<TalkTab> = emptyList(),
    val running: Boolean = false,
    val runError: String? = null,
    /** How the last run went, for the screen to play. */
    val feedback: HapticCue? = null,
    /** The changes said to the plan since its sentence, in order. */
    val changes: List<String> = emptyList(),
    /** What the last change did to the plan; "" before any. */
    val changed: String = "",
    /** Set while a change is said to the plan and on its way. */
    val base: TalkBase? = null,
    val answer: TalkAnswer? = null,
    /** The sentence came from a take rather than the keyboard. */
    val spoken: Boolean = false
) {
    val hasText: Boolean get() = text.trimmingWhitespace().isNotEmpty()

    /** The sentence the plan was made from, also while a change is said to it. */
    val sentence: String get() = (base?.text ?: text).trimmingWhitespace()

    /** A change is being said to the plan, rather than a new sentence. */
    val changing: Boolean get() = base != null

    /**
     * The Talk button shows: the live Mac makes plans and has projects to make them for,
     * and it's connected, coming back quietly, or the sheet is already up.
     */
    fun offered(hasProjects: Boolean, ready: Boolean, quietReconnect: Boolean): Boolean =
        available && hasProjects && (open || ready || quietReconnect)
}
