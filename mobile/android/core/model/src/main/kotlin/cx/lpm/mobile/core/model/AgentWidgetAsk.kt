package cx.lpm.mobile.core.model

import kotlinx.serialization.Serializable

/**
 * What a waiting agent asks, with the answers one press gives, as a tall Agents widget
 * shows it under the agent's row (iOS `AgentWidgetAsk`): a question's choices, or Allow
 * and Deny for a permission prompt, then "Don't ask again" when the prompt has it. It
 * comes from the Waiting alert's `dialog` (PROTOCOL.md, Answering from a notification)
 * or, while the app is open, from the dialog the Mac read off the terminal, under the
 * rules an alert's buttons follow.
 */
@Serializable
data class AgentWidgetAsk(
    /** The dialog's id: the Mac takes an answer only while that dialog is on screen. */
    val id: String,
    /** The report it answers, as the Mac stamped it. */
    val ts: Long,
    val question: String,
    /** The lines about it: the command, the file. */
    val details: String = "",
    val options: List<Option>,
    /** It can also be answered in words, which a widget has no field for. */
    val written: Boolean = false,
    /** The box for those words, for the watch, which has a field. */
    val input: Input? = null,
    /** Why the last answer didn't land. */
    val error: String? = null
) {
    @Serializable
    enum class Action {
        Allow,
        Deny,
        Pick,

        /** The yes that stops the same question coming back. */
        Always
    }

    @Serializable
    data class Option(
        val action: Action,
        /**
         * The choice it picks; for Allow, the one highlighted when it was read; for
         * Always, the one that stops the question coming back.
         */
        val key: String,
        val label: String
    )

    /** The text box an answer can be written in, and its button's name. */
    @Serializable
    data class Input(val key: String, val title: String)

    companion object {
        /** The most choices a question is answered from here with, as in its alert. */
        const val MAX_OPTIONS = 6

        /**
         * A dialog the Mac read off a terminal, when one press answers it: not a form of
         * several questions, a pick-many question, or an MCP server's form.
         */
        fun of(read: AgentDialogRead): AgentWidgetAsk? {
            val dialog = read.dialog ?: return null
            if (read.key.isEmpty() || dialog.tabs != null || dialog.mcpForm != null ||
                dialog.submit != null || dialog.options.any { it.checked != null }
            ) {
                return null
            }
            val plain = dialog.options.filterNot { it.typed }
            if (plain.isEmpty() || plain.size > MAX_OPTIONS) return null
            return AgentWidgetAsk(
                id = dialog.id,
                ts = read.ts,
                question = dialog.question,
                details = (
                    dialog.details.filter { it.isNotEmpty() } +
                        listOfNotNull(AgentAskDetails.leftOut(dialog.more.size + dialog.folded))
                    ).joinToString("\n"),
                options = plain.map { Option(Action.Pick, it.key, it.label) },
                written = dialog.options.any { it.input || it.amends }
            )
        }
    }
}

/**
 * One option pressed on the Agents widget (iOS `AgentWidgetAnswer`): the agent's tab, the
 * question it was read from and the answer, all as the widget showed them.
 */
@Serializable
data class AgentWidgetAnswer(
    val macId: String,
    val project: String,
    val terminalId: String,
    /** The status entry key. */
    val key: String,
    val ts: Long,
    val dialog: String,
    val action: AgentWidgetAsk.Action,
    val option: String
) {
    sealed interface Outcome {
        data object Sent : Outcome

        /** The Mac turned it down: the question isn't what the agent asks any more. */
        data class Refused(val error: String) : Outcome

        /** It never got there, so it can be pressed again. */
        data class Unreachable(val error: String) : Outcome
    }

    companion object {
        /** Null for a row with no terminal or no question to answer. */
        fun of(option: AgentWidgetAsk.Option, item: AgentWidgetItem): AgentWidgetAnswer? {
            val ask = item.row.ask ?: return null
            return AgentWidgetAnswer(
                macId = item.macId.ifEmpty { return null },
                project = item.row.project,
                terminalId = item.row.terminalId ?: return null,
                key = item.row.key,
                ts = ask.ts,
                dialog = ask.id,
                action = option.action,
                option = option.key
            )
        }
    }
}

/** The row [answer] was pressed on, while it still shows that question. */
private fun AgentWidgetRow.asks(answer: AgentWidgetAnswer): Boolean =
    project == answer.project && key == answer.key && ask?.id == answer.dialog &&
        ask.ts == answer.ts

/** Whether the widget shows the question [answer] is for, with that option on it. */
fun List<AgentWidgetMac>.offers(answer: AgentWidgetAnswer): Boolean = any { mac ->
    mac.id == answer.macId && mac.rows.any { row ->
        row.asks(answer) && row.terminalId == answer.terminalId &&
            row.ask?.options.orEmpty().any {
                it.action == answer.action && it.key == answer.option
            }
    }
}

/**
 * [outcome] written on the row [answer] was pressed on, while that row still shows the
 * same question. An answered agent goes on: a push says when it next stops.
 */
fun List<AgentWidgetMac>.settled(
    answer: AgentWidgetAnswer,
    outcome: AgentWidgetAnswer.Outcome,
    now: Long
): List<AgentWidgetMac> = map { mac ->
    if (mac.id != answer.macId || mac.rows.none { it.asks(answer) }) return@map mac
    mac.copy(
        rows = mac.rows.map { row ->
            if (row.asks(answer)) row.settled(outcome, now) else row
        }
    )
}

/** The same for an answer pressed elsewhere, on the row still waiting as it was then. */
fun List<AgentWidgetMac>.settled(
    wait: AgentWidgetWait,
    outcome: AgentWidgetAnswer.Outcome,
    now: Long
): List<AgentWidgetMac> = map { mac ->
    val another = !wait.serverId.isNullOrEmpty() && wait.serverId != mac.id
    if (another || mac.rows.none(wait::matches)) return@map mac
    mac.copy(
        rows = mac.rows.map { if (wait.matches(it)) it.settled(outcome, now) else it }
    )
}

/**
 * The wait an answer was for, when it didn't come from the widget: the agent, and the
 * report its notification was about.
 */
data class AgentWidgetWait(
    val serverId: String?,
    val project: String,
    /** The status entry key. */
    val key: String,
    val ts: Long
) {
    fun matches(row: AgentWidgetRow): Boolean = row.project == project && row.key == key &&
        row.state == AgentState.NeedsYou && (row.since ?: 0) <= ts
}

private fun AgentWidgetRow.settled(outcome: AgentWidgetAnswer.Outcome, now: Long): AgentWidgetRow =
    when (outcome) {
        AgentWidgetAnswer.Outcome.Sent -> copy(
            ask = null,
            answered = true,
            state = AgentState.Working,
            since = now,
            until = null
        )

        is AgentWidgetAnswer.Outcome.Refused ->
            copy(ask = ask?.copy(error = outcome.error, options = emptyList(), input = null))

        is AgentWidgetAnswer.Outcome.Unreachable -> copy(ask = ask?.copy(error = outcome.error))
    }

/**
 * What's left once the Mac withdrew the statuses [gone] names: their rows go, but for one
 * answered from the widget, whose wait is what ended.
 */
fun List<AgentWidgetRow>.withdrawing(gone: (AgentWidgetRow) -> Boolean): List<AgentWidgetRow> =
    mapNotNull { row ->
        when {
            !gone(row) -> row
            row.answered -> row.copy(answered = false)
            else -> null
        }
    }

/**
 * These rows with the questions [old] had for the waits that still stand, where the live
 * list hasn't read them off the terminal itself.
 */
fun AgentWidgetMac.keepingAsks(old: AgentWidgetMac): AgentWidgetMac = copy(
    rows = rows.map { row ->
        if (row.state != AgentState.NeedsYou || row.ask != null) return@map row
        val ask = old.rows.firstOrNull { it.project == row.project && it.key == row.key }?.ask
        row.copy(ask = ask?.takeIf { it.ts >= (row.since ?: 0) })
    }
)
