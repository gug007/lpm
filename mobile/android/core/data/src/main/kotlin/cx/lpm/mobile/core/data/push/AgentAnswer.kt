package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.isAnswerTooLong

/**
 * The answers a notification can send back to the agent it is about, as the Mac
 * offers them in the alert's `actions` (iOS `AgentAnswerAction`, PROTOCOL.md
 * "Answering from a notification").
 */
enum class AgentAnswerAction(val wire: String) {
    Allow("allow"),
    Deny("deny"),
    Reply("reply"),

    /** One of a question's choices. */
    Pick("pick"),

    /** Words written in a question's text box. */
    Input("input"),

    /**
     * The yes that stops the same question coming back, as the alert's `dialog.always`
     * names it; the Mac lists it in no `actions`.
     */
    Always("always")
    ;

    companion object {
        fun of(wire: String?): AgentAnswerAction? = entries.firstOrNull { it.wire == wire }

        /**
         * The buttons a payload's `actions` show: Allow and Deny together for a plain
         * permission prompt, after what to do instead when its no takes words, a
         * question's choices and its text box, else Reply; none for anything else.
         */
        fun offered(actions: List<String>): List<AgentAnswerAction> {
            val offered = actions.mapNotNull(::of).toSet()
            return when {
                offered.containsAll(listOf(Allow, Deny)) ->
                    listOfNotNull(Input.takeIf { it in offered }, Allow, Deny)

                Pick in offered -> listOfNotNull(Pick, Input.takeIf { it in offered })

                Reply in offered -> listOf(Reply)

                else -> emptyList()
            }
        }
    }
}

/**
 * One answer to an alert's report: the Mac types it in only while that same
 * report (`key`, `terminalId`, `ts`) still stands. `serverId` names the Mac. An
 * Allow names the dialog the notification showed and the choice it named
 * (`dialog`, `option`), so Enter lands only while that choice is highlighted; a Deny
 * names the dialog, so Esc turns down no other; a "Don't ask again" and a question's
 * button name the dialog and the choice or text box they answer.
 */
data class AgentAnswer(
    val serverId: String?,
    val project: String,
    val terminalId: String,
    val key: String,
    val ts: Long,
    val action: AgentAnswerAction,
    val text: String? = null,
    val dialog: String? = null,
    val option: String? = null
) {
    /** Words for a question's box that the Mac would turn down, which aren't sent. */
    val isTooLong: Boolean
        get() = action == AgentAnswerAction.Input && isAnswerTooLong(text.orEmpty())
}

/** How sending an answer went. */
sealed interface AnswerOutcome {
    data object Sent : AnswerOutcome

    /** The Mac turned it down; `error` is its sentence for the user. */
    data class Refused(val error: String) : AnswerOutcome

    /** No answer from the Mac in time. */
    data class Unreachable(val macName: String?) : AnswerOutcome

    /** The alert's Mac isn't saved on this phone any more. */
    data object UnknownMac : AnswerOutcome
}
