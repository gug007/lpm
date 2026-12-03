package cx.lpm.mobile.core.model

import java.text.NumberFormat
import java.time.LocalDate

/**
 * The conversation as it's drawn (the desktop's `rows.ts`): prompts, answers and
 * notices a row each; neighbouring calls one card of steps; a subagent and a to-do list
 * cards of their own; a finished turn's work behind one line; where a day starts, a gap
 * in the same day, and what a finished turn came to.
 */
sealed interface ConversationRow {
    val id: String

    /** A prompt, an answer or a notice. */
    data class Entry(val item: ConversationItem) : ConversationRow {
        override val id: String get() = item.id
    }

    /** Neighbouring calls on one card, a line each. */
    data class Steps(val steps: List<ConversationStep>) : ConversationRow {
        override val id: String get() = "steps:" + steps.first().items.first().id
    }

    /** A subagent's call. */
    data class Agent(
        val item: ConversationItem,
        val tool: ConversationTool,
        val run: ConversationAgentRun
    ) : ConversationRow {
        override val id: String get() = item.id
    }

    /** The to-do list an update left. */
    data class Plan(val item: ConversationItem, val todos: List<ConversationTodo>) :
        ConversationRow {
        override val id: String get() = item.id
    }

    /** A finished turn's work, behind one line. */
    data class Work(val work: ConversationTurnWork) : ConversationRow {
        override val id: String get() = "work:" + work.turn
    }

    /** Where a day starts, above the entry [first]. */
    data class Day(val day: LocalDate, val first: String) : ConversationRow {
        override val id: String get() = "day:$first"
    }

    /** Above a prompt sent [hours] after the entry before it, the same day. */
    data class Gap(val hours: Int, val prompt: String) : ConversationRow {
        override val id: String get() = "gap:$prompt"

        /** "An hour later", "2 hours later". */
        val label: String get() = if (hours == 1) "An hour later" else "$hours hours later"
    }

    data class TurnEnd(val end: ConversationTurnEnd) : ConversationRow {
        override val id: String get() = "turnEnd:" + end.turn
    }

    /** Whether entry [entry] is in the row, folded away or not. */
    fun holds(entry: String): Boolean = when (this) {
        is Entry -> item.id == entry
        is Agent -> item.id == entry
        is Plan -> item.id == entry
        is Steps -> steps.any { step -> step.items.any { it.id == entry } }
        is Work -> work.rows.any { it.holds(entry) }
        is Day, is Gap, is TurnEnd -> false
    }

    companion object
}

/** One line of a run of steps: a call, or neighbouring reads and searches as one. */
sealed interface ConversationStep {
    val id: String

    /** The calls the line shows. */
    val items: List<ConversationItem>

    data class Call(val item: ConversationItem, val tool: ConversationTool) : ConversationStep {
        override val id: String get() = item.id
        override val items: List<ConversationItem> get() = listOf(item)
    }

    data class Lookups(override val items: List<ConversationItem>) : ConversationStep {
        override val id: String get() = "lookups:" + items.first().id

        private val calls: List<ConversationTool> get() = items.mapNotNull { it.tool }
        val reads: Int get() = calls.count { it.isRead }
        val searches: Int get() = calls.count { !it.isRead }
        val failed: Boolean get() = calls.any { it.state == ConversationTool.State.Failed }

        /** The last call, while it has no result yet. */
        val running: ConversationTool?
            get() = calls.lastOrNull()?.takeIf { it.state == ConversationTool.State.Running }
    }
}

/** A finished turn's work, between its prompt and its answer. */
data class ConversationTurnWork(
    /** The turn's prompt. */
    val turn: String,
    /** Seconds. */
    val worked: Double?,
    val steps: Int,
    /** Files edited. */
    val edited: Int,
    /** Commands run. */
    val ran: Int,
    val rows: List<ConversationRow>
) {
    /** "14 steps, edited 3 files, ran 4 commands". */
    val label: String
        get() = listOfNotNull(
            count(steps, "step", "steps"),
            if (edited > 0) "edited " + count(edited, "file", "files") else null,
            if (ran > 0) "ran " + count(ran, "command", "commands") else null
        ).joinToString(", ")

    private fun count(n: Int, one: String, many: String) =
        NumberFormat.getIntegerInstance().format(n) + " " + if (n == 1) one else many
}
