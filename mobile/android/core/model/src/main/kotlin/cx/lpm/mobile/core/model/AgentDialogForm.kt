package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** One of a form's tabs: a question, or the last, Submit (PROTOCOL.md, A question form). */
data class AgentDialogTab(
    val label: String,
    /** A question answered; Submit always is. */
    val done: Boolean,
    /** The tab on screen now. */
    val current: Boolean
) {
    companion object {
        fun parse(o: JsonObject): AgentDialogTab = AgentDialogTab(
            label = o.string("label").orEmpty(),
            done = o.bool("done") ?: false,
            current = o.bool("current") ?: false
        )
    }
}

/** What a form's controls do, sent as `answerAgent`'s `form`. */
sealed interface AgentFormAction {
    val kind: String

    /** Move to tab [to], counted from 0. */
    data class Tab(val to: Int) : AgentFormAction {
        override val kind: String get() = "tab"
    }

    /** The next question (1) or the previous (-1). */
    data class Step(val by: Int) : AgentFormAction {
        override val kind: String get() = "step"
    }

    /** The highlight down (1) or up (-1), which shows that option's preview. */
    data class Move(val by: Int) : AgentFormAction {
        override val kind: String get() = "move"
    }

    /** [text] as the question's note; "" clears it. */
    data class Note(val text: String) : AgentFormAction {
        override val kind: String get() = "note"
    }

    /** Declines the whole form. */
    data object Cancel : AgentFormAction {
        override val kind: String get() = "cancel"
    }
}
