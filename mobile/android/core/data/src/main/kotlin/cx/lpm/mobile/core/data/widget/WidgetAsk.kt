package cx.lpm.mobile.core.data.widget

import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushChoices
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.numberLong
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.serialization.json.JsonObject

/** What an agent status push asks; null when its alert offers no buttons. */
internal fun widgetAsk(push: JsonObject): AgentWidgetAsk? {
    if (push.string("status") != "Waiting") return null
    val ts = push.numberLong("ts") ?: return null
    val offered = push.strings("actions").orEmpty().mapNotNull(AgentAnswerAction::of).toSet()
    if (offered.containsAll(listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny))) {
        PushDialog.parse(push.obj("dialog"))?.let {
            return it.widgetAsk(ts).offering(offered)
        }
    }
    if (AgentAnswerAction.Pick !in offered) return null
    return PushChoices.parse(push.obj("dialog"))?.widgetAsk(ts)?.offering(offered)
}

private fun AgentWidgetAsk.offering(actions: Set<AgentAnswerAction>) =
    if (AgentAnswerAction.Input in actions) this else copy(input = null)

/** A permission prompt, as its alert or a live update carries it. */
fun PushDialog.widgetAsk(ts: Long) = AgentWidgetAsk(
    id = id,
    ts = ts,
    question = question,
    details = text,
    options = listOf(
        AgentWidgetAsk.Option(AgentWidgetAsk.Action.Allow, allowKey, "Allow"),
        AgentWidgetAsk.Option(AgentWidgetAsk.Action.Deny, "", "Deny")
    ),
    written = inputKey != null,
    input = inputKey?.let { AgentWidgetAsk.Input(it, inputTitle) }
)

private fun PushChoices.widgetAsk(ts: Long) = AgentWidgetAsk(
    id = id,
    ts = ts,
    question = question,
    details = details.joinToString("\n"),
    options = choices.map {
        AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, it.key, it.label)
    },
    written = inputKey != null,
    input = inputKey?.let { AgentWidgetAsk.Input(it, inputTitle) }
)

/** An option pressed on the Agents widget, as its Mac takes it. */
internal fun AgentWidgetAnswer.toAgentAnswer(): AgentAnswer {
    val deny = action == AgentWidgetAsk.Action.Deny
    return AgentAnswer(
        serverId = macId,
        project = project,
        terminalId = terminalId,
        key = key,
        ts = ts,
        action = when (action) {
            AgentWidgetAsk.Action.Allow -> AgentAnswerAction.Allow
            AgentWidgetAsk.Action.Deny -> AgentAnswerAction.Deny
            AgentWidgetAsk.Action.Pick -> AgentAnswerAction.Pick
        },
        dialog = dialog.takeUnless { deny },
        option = option.takeUnless { deny }
    )
}
