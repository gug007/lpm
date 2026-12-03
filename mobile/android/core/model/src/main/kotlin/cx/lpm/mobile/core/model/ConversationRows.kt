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

    /**
     * A finished turn's closing words, which keep their actions under them: one entry
     * when written in pieces, [lead] the pieces before [item].
     */
    data class Reply(val item: ConversationItem, val lead: List<ConversationItem>) :
        ConversationRow {
        override val id: String get() = item.id

        /** The pieces' words, as one answer. */
        val text: String
            get() = (lead + item).mapNotNull { (it.kind as? ConversationItem.Kind.Text)?.text }
                .joinToString("\n\n")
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

    /** The to-do list an update left; [id] the update's. */
    data class Plan(override val id: String, val todos: List<ConversationTodo>) : ConversationRow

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
        is Reply -> item.id == entry || lead.any { it.id == entry }
        is Agent -> item.id == entry
        is Plan -> id == entry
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

        private val calls: List<ConversationTool> get() = items.mapNotNull {
            it.tool
        }.filter { it.isLookup }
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
    val rows: List<ConversationRow>,
    /** Calls still failed when the turn ended, shown without opening it. */
    val failed: List<ConversationStep.Call> = emptyList(),
    /** Failed calls a later run of the same step put right. */
    val fixed: Int = 0
) {
    /** "1 failed", while a call is. */
    val failedLabel: String? get() = if (failed.isEmpty()) null else "${count(failed.size)} failed"

    /** "1 failed, then passed": failures a later run of the same step put right. */
    val fixedLabel: String? get() = if (fixed == 0) null else "${count(fixed)} failed, then passed"

    /** "14 steps, edited 3 files, ran 4 commands". */
    val label: String
        get() = listOfNotNull(
            count(steps, "step", "steps"),
            if (edited > 0) "edited " + count(edited, "file", "files") else null,
            if (ran > 0) "ran " + count(ran, "command", "commands") else null
        ).joinToString(", ")

    private fun count(n: Int, one: String, many: String) =
        count(n) + " " + if (n == 1) one else many

    private fun count(n: Int) = NumberFormat.getIntegerInstance().format(n)
}
