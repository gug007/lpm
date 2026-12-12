package cx.lpm.mobile.core.model

import java.text.NumberFormat
import java.time.LocalDate

/**
 * The conversation as it's drawn (the desktop's `rows.ts`): prompts, answers and
 * notices a row each; neighbouring calls one card of steps; a subagent and a to-do list
 * cards of their own; a finished turn's work behind one line; where a day starts, a gap
 * in the same day, what a finished turn came to, and where a stopped one had got to.
 */
sealed interface ConversationRow {
    val id: String

    /** A prompt, an answer or a notice. */
    data class Entry(val item: ConversationItem) : ConversationRow {
        override val id: String get() = item.id
    }

    /**
     * A finished turn's closing words, which keep their actions under them: one entry
     * when written in pieces, [lead] the pieces before [item], and [meta] what the turn
     * ran on and took.
     */
    data class Reply(
        val item: ConversationItem,
        val lead: List<ConversationItem>,
        val meta: ConversationReplyMeta? = null
    ) : ConversationRow {
        override val id: String get() = item.id

        /** The pieces' words, as one answer. */
        val text: String
            get() = (lead + item).mapNotNull { (it.kind as? ConversationItem.Kind.Text)?.text }
                .joinToString("\n\n")
    }

    /**
     * Neighbouring calls on one card, a line each; [over] once the agent has written past
     * them in a turn still going, when they fold behind one line.
     */
    data class Steps(val steps: List<ConversationStep>, val over: Boolean = false) :
        ConversationRow {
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

    /** Subagents sent off together, one after another with nothing between. */
    data class Agents(val agents: List<Agent>) : ConversationRow {
        override val id: String get() = "agents:" + agents.first().item.id
    }

    /** A plan the agent put up for approval, as a document of its own. */
    data class Proposal(val item: ConversationItem, val tool: ConversationTool, val plan: String) :
        ConversationRow {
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

    /** Where this chat and a fork of it part. */
    data class Fork(val mark: ConversationForkMark) : ConversationRow {
        override val id: String get() = "fork:" + mark.id
    }

    /** A stop that ended its turn, and where the turn had got to. */
    data class Stopped(val item: ConversationItem, val recap: ConversationStopRecap) :
        ConversationRow {
        override val id: String get() = item.id
    }

    /** Whether entry [entry] is in the row, folded away or not. */
    fun holds(entry: String): Boolean = when (this) {
        is Entry -> item.id == entry
        is Stopped -> item.id == entry
        is Reply -> item.id == entry || lead.any { it.id == entry }
        is Agent -> item.id == entry
        is Proposal -> item.id == entry
        is Agents -> agents.any { it.item.id == entry }
        is Plan -> id == entry
        is Steps -> steps.any { step -> step.items.any { it.id == entry } }
        is Work -> work.rows.any { it.holds(entry) }
        is Day, is Gap, is TurnEnd, is Fork -> false
    }

    companion object
}

/**
 * One line of a run of steps: a call, neighbouring reads and searches as one, neighbouring
 * commands that are over as one, or in a finished turn's work, neighbouring edits as one.
 */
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

        /** The last call, while it has no result yet. */
        val running: ConversationTool?
            get() = calls.lastOrNull()?.takeIf { it.state == ConversationTool.State.Running }
    }

    data class Commands(override val items: List<ConversationItem>) : ConversationStep {
        override val id: String get() = "commands:" + items.first().id

        val ran: Int get() = items.count { it.tool?.what == "run" }
    }

    data class Edits(override val items: List<ConversationItem>) : ConversationStep {
        override val id: String get() = "edits:" + items.first().id
    }
}

/**
 * A finished turn's work, between its prompt and its answer, and what it came to by kind
 * of step ([parts]).
 */
data class ConversationTurnWork(
    /** The turn's prompt. */
    val turn: String,
    /** Seconds. */
    val worked: Double?,
    /**
     * What the work did, a part a kind, leaving out what's none:
     * "1 agent", "read 3", "searched 1", "edited 5", "ran 2", "2 more".
     */
    val parts: List<ConversationWorkPart> = emptyList(),
    val rows: List<ConversationRow> = emptyList(),
    /** Calls still failed when the turn ended, shown without opening it. */
    val failed: List<ConversationStep.Call> = emptyList(),
    /** Failed calls a later run of the same step put right: retried. */
    val fixed: Int = 0,
    /** Calls the work made, thoughts aside. */
    val steps: Int = 0
) {
    /**
     * Whether none of the calls worked: one failure among calls that did is told by its
     * red count, not by the line's mark.
     */
    val allFailed: Boolean get() = failed.isNotEmpty() && failed.size == steps

    /** "1 failed", while a call is. */
    val failedLabel: String? get() = if (failed.isEmpty()) null else "${count(failed.size)} failed"

    /** "1 retried": failures a later run of the same step put right. */
    val fixedLabel: String? get() = if (fixed == 0) null else "${count(fixed)} retried"

    private fun count(n: Int) = NumberFormat.getIntegerInstance().format(n)
}
