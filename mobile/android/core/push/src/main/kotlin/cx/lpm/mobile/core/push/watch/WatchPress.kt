package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk
import cx.lpm.mobile.core.push.AnswerRequest

/**
 * A notification button as the watch names it, sent back as is: an agent's answer
 * ("allow", "pick:<choice>", "input:<text box>") or an automation question's press
 * ("ask:yes", "ask:pick:2", "ask:words").
 */
internal sealed interface WatchPress {
    data class Answer(val action: AgentAnswerAction, val option: String? = null) : WatchPress

    data class Ask(val press: PushAsk.Press) : WatchPress

    val id: String
        get() = when (this) {
            is Answer -> option?.let { "${action.wire}:$it" } ?: action.wire
            is Ask -> ASK + press.wire
        }

    /** The press as the notification's own button sends it to [AnswerRequest]. */
    fun request(alert: PushAlert, tag: String, text: String?): AnswerRequest = when (this) {
        is Answer -> AnswerRequest(alert, tag, action, text, option)
        is Ask -> AnswerRequest(alert, tag, null, text, press = press)
    }

    companion object {
        private const val ASK = "ask:"

        fun of(id: String): WatchPress? {
            if (id.startsWith(ASK)) return PushAsk.Press.of(id.removePrefix(ASK))?.let(::Ask)
            val action = AgentAnswerAction.of(id.substringBefore(':')) ?: return null
            return Answer(action, id.substringAfter(':', "").ifEmpty { null })
        }
    }
}
