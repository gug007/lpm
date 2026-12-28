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

/** Whether both are questions of the same form. */
fun AgentDialog.sameForm(other: AgentDialog): Boolean =
    tabs != null && tabs.map { it.label } == other.tabs?.map { it.label }

/**
 * Whether an answer given to [other], for [option] when it's one's, still goes to this: boxes
 * other than its own may have been ticked since and the form's other questions answered,
 * which changes its id.
 */
fun AgentDialog.stillAsks(other: AgentDialog, option: AgentDialogOption? = null): Boolean {
    if (id == other.id) return true
    val now = option?.let { o -> options.firstOrNull { it.key == o.key } }
    if (option?.checked != now?.checked) return false
    val ticks = tabs != null || options.any { it.checked != null }
    return ticks && question == other.question && details == other.details &&
        tabs?.map { it.label } == other.tabs?.map { it.label } && currentTab == other.currentTab &&
        options.map { it.key to it.label } == other.options.map { it.key to it.label }
}

/** The place in the form of the question on screen, counted from 0; -1 for none. */
val AgentDialog.currentTab: Int get() = tabs?.indexOfFirst { it.current } ?: -1

private val cancel = Regex("^cancel$", RegexOption.IGNORE_CASE)

/**
 * The agent asks a question of its own, which has no "No" to turn it down with, as a
 * permission prompt or a plan has.
 */
val AgentDialog.asksQuestion: Boolean
    get() = mcpForm == null && (
        tabs != null || preview != null ||
            options.any { it.chat || (it.input && !it.approves && !it.amends) }
        )

/** Whether [option], on a form's Submit step, puts its questions away rather than answering. */
fun AgentDialog.cancels(option: AgentDialogOption): Boolean =
    tabs?.lastOrNull()?.current == true && cancel.matches(option.label.trim())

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
