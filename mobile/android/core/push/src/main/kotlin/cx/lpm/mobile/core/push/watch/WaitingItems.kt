package cx.lpm.mobile.core.push.watch

import android.content.Context
import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.serverIdsMatch
import cx.lpm.mobile.core.data.widget.answer
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.push.R
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchQuestion
import cx.lpm.mobile.core.watch.WatchSuggestions

/**
 * The watch's list past the notifications (iOS `WatchItems+Agents`): an agent that still
 * waits after its notification was cleared, or that never had one, stays until it's
 * answered.
 */
private const val AGENT = "agent:"

internal val WatchAgents.Agent.itemId: String get() = AGENT + id

internal fun isAgentItem(id: String): Boolean = id.startsWith(AGENT)

/**
 * The items the notifications [shown] make, without those whose agent has moved on
 * since, and with the waiting agents they leave out.
 */
internal fun Context.watchItems(
    shown: List<WatchItems.Shown>,
    agents: WatchAgents
): List<WatchItem> {
    val standing = shown.filterNot { it.isOver(agents) }
    val named = standing.filter { it.buttons.isNotEmpty() }
    val others = agents.waiting.filter { agent -> named.none { it.isAbout(agent) } }
    return WatchItems.ordered(WatchItems.items(standing) + others.map(::item))
}

private fun Context.item(agent: WatchAgents.Agent): WatchItem {
    // Refused once, what was read is no longer what the agent asks.
    val ask = agent.row.ask?.takeIf { it.options.isNotEmpty() }
    val details = ask?.details?.split("\n").orEmpty().filter { it.isNotEmpty() }
    val allows = ask?.allows == true
    return WatchItem(
        id = agent.itemId,
        kind = WatchItems.kind(permission = allows, finished = false),
        title = agent.project,
        from = agent.row.title,
        headline = ask?.question.orEmpty().ifEmpty { "Waiting for you" },
        details = details,
        code = if (allows) WatchItems.code(details) else null,
        date = agent.row.since ?: agent.asOf,
        buttons = ask?.let(::waitingButtons).orEmpty(),
        asOf = agent.asOf,
        demo = agent.macId == DemoServer.SERVER_ID,
        asked = ask?.let(::asked)
    )
}

/** The question an agent without a notification asks, as its buttons answer it. */
internal fun asked(ask: AgentWidgetAsk): WatchQuestion = WatchQuestion(ask.id, ask.ts)

/** An automation's question has a status key of its own, which no agent reports. */
private val WatchItems.Shown.isAgent: Boolean
    get() = alert.target != "automation" && alert.statusKey.isNotEmpty()

private fun WatchItems.Shown.isAbout(agent: WatchAgents.Agent): Boolean =
    isAgent && alert.project == agent.row.project && alert.statusKey == agent.row.key &&
        serverIdsMatch(alert.serverId, agent.macId)

private fun WatchItems.Shown.isOver(agents: WatchAgents): Boolean = isAgent && agents.movedOn(
    macId = alert.serverId,
    project = alert.project,
    key = alert.statusKey,
    blocks = alert.status == "Waiting",
    at = alert.ts ?: date
)

private val AgentWidgetAsk.allows: Boolean
    get() = options.any { it.action == AgentWidgetAsk.Action.Allow }

/**
 * The buttons the wait's notification would have: the box for words first on a
 * permission prompt, and last on a question; "Don't ask again" after Deny.
 */
internal fun Context.waitingButtons(ask: AgentWidgetAsk): List<WatchButton> {
    val presses = ask.options.map {
        val keyed =
            it.action == AgentWidgetAsk.Action.Pick || it.action == AgentWidgetAsk.Action.Always
        WatchButton(
            id = WatchPress.Answer(it.action.answer, it.key.takeIf { keyed }).id,
            title = it.label,
            destructive = it.action == AgentWidgetAsk.Action.Deny
        )
    }
    val input = ask.input ?: return presses
    val allows = ask.allows
    val box = WatchButton(
        id = WatchPress.Answer(AgentAnswerAction.Input, input.key).id,
        title = input.title,
        written = true,
        placeholder = getString(
            if (allows) R.string.answer_instead_hint else R.string.answer_input_hint
        ),
        suggestions = if (allows) WatchSuggestions.instead else emptyList()
    )
    return if (allows) listOf(box) + presses else presses + box
}

/**
 * A press on the watch for an agent whose notification is gone. Null for a press the
 * agent's question doesn't take, or a written one without words.
 */
internal fun WatchPress.Answer.to(agent: WatchAgents.Agent, text: String?): AgentAnswer? {
    val ask = agent.row.ask ?: return null
    val written = action == AgentAnswerAction.Input
    if (written && text.isNullOrBlank()) return null
    return AgentAnswer(
        serverId = agent.macId,
        project = agent.row.project,
        terminalId = agent.row.terminalId ?: return null,
        key = agent.row.key,
        ts = ask.ts,
        action = action,
        text = text?.takeIf { written },
        dialog = ask.id,
        option = when (action) {
            AgentAnswerAction.Allow ->
                ask.options.firstOrNull { it.action == AgentWidgetAsk.Action.Allow }?.key

            AgentAnswerAction.Deny -> null

            else -> option ?: return null
        }
    )
}
