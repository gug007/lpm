package cx.lpm.mobile.core.model

import java.text.NumberFormat

/**
 * One kind of step a finished turn's work line counts: "read 3", with its icon (the
 * desktop's conversation/workTally.ts).
 */
data class ConversationWorkPart(val kind: Kind, val text: String) {
    /** In the order a turn usually goes. */
    enum class Kind {
        Agents,
        Read,
        Searched,
        Edited,
        Ran,
        Other;

        fun text(n: Int): String = when (this) {
            Agents -> if (n == 1) "1 agent" else "$n agents"
            Read -> "read $n"
            Searched -> "searched $n"
            Edited -> "edited $n"
            Ran -> "ran $n"
            Other -> "$n more"
        }
    }
}

/**
 * Edits made one after another in a finished turn, added up for their one line:
 * "Edited 3 files" +24 −2. [files] by path; an edit without one counts on its own.
 */
data class ConversationEditsSum(val files: Int, val added: Int, val removed: Int) {
    val label: String
        get() = "Edited ${NumberFormat.getIntegerInstance().format(files)} " +
            if (files == 1) "file" else "files"

    companion object {
        fun of(items: List<ConversationItem>): ConversationEditsSum {
            val calls = items.mapNotNull { item -> item.tool?.let { item.id to it } }
            return ConversationEditsSum(
                files = calls.map { (id, call) -> call.path.ifEmpty { id } }.toSet().size,
                added = calls.sumOf { it.second.added ?: 0 },
                removed = calls.sumOf { it.second.removed ?: 0 }
            )
        }
    }
}

/**
 * What [work] came to, by kind of step: a subagent counts as an agent rather than as
 * what kind of call it is, and edits count the files they changed.
 */
internal fun tally(
    turn: String,
    worked: Double?,
    work: List<ConversationItem>,
    rows: List<ConversationRow>
): ConversationTurnWork {
    val tools = work.mapNotNull { it.tool }.filter { it.todos == null && !it.isThought }
    val edited = tools.filter {
        it.what == "edit" && it.state == ConversationTool.State.Done && it.path.isNotEmpty()
    }
    fun of(what: String) = tools.count { it.what == what && it.agent == null }
    val parts = ConversationWorkPart.Kind.entries.mapNotNull { kind ->
        val n = when (kind) {
            ConversationWorkPart.Kind.Agents -> tools.count { it.agent != null }
            ConversationWorkPart.Kind.Read -> of("read")
            ConversationWorkPart.Kind.Searched -> of("search")
            ConversationWorkPart.Kind.Edited -> edited.map { it.path }.toSet().size
            ConversationWorkPart.Kind.Ran -> of("run")
            ConversationWorkPart.Kind.Other -> of("other")
        }
        if (n > 0) ConversationWorkPart(kind, kind.text(n)) else null
    }
    return ConversationTurnWork(
        turn = turn,
        worked = worked,
        parts = parts,
        rows = rows,
        failures = ConversationFailures.of(tools),
        steps = tools.size
    )
}

/**
 * A turn's items, each failed call marked [ConversationTool.retried] when a later run of
 * the same step put it right, so it draws as tried again rather than as a failure, or
 * [ConversationTool.gotPast] when another step worked after it (the desktop's markFailures).
 */
internal fun markFailures(turn: List<ConversationItem>): List<ConversationItem> {
    fun ConversationTool.stillFailed() = state == ConversationTool.State.Failed && !retried
    if (turn.none { it.tool?.stillFailed() == true }) return turn
    val items = turn.toMutableList()
    val workedLater = mutableSetOf<Triple<String, String, String>>()
    for (i in turn.indices.reversed()) {
        val call = turn[i].tool ?: continue
        val step = Triple(call.what, call.subject, call.path)
        if (call.state == ConversationTool.State.Done && call.todos == null && !call.isThought) {
            workedLater += step
        } else if (call.stillFailed() && workedLater.isNotEmpty()) {
            val putRight = step in workedLater
            val marked = if (putRight) call.copy(retried = true) else call.copy(gotPast = true)
            items[i] = turn[i].copy(kind = ConversationItem.Kind.Tool(marked))
        }
    }
    return items
}

/** How many of a run of calls failed, as its line says it. */
data class ConversationFailures(
    /** Calls still failed. */
    val failed: Int = 0,
    /** Failed calls a later run of the same step put right: retried. */
    val fixed: Int = 0,
    /** Nothing worked after one still failed: the one to look at, so it's told in red. */
    val stuck: Boolean = false
) {
    /** "1 failed", while a call is. */
    val failedLabel: String? get() = if (failed == 0) null else "${count(failed)} failed"

    /** "1 retried". */
    val fixedLabel: String? get() = if (fixed == 0) null else "${count(fixed)} retried"

    private fun count(n: Int) = NumberFormat.getIntegerInstance().format(n)

    companion object {
        fun of(calls: List<ConversationTool>): ConversationFailures {
            val open = calls.filter { it.state == ConversationTool.State.Failed && !it.retried }
            return ConversationFailures(
                failed = open.size,
                fixed = calls.count { it.retried },
                stuck = open.any { !it.gotPast }
            )
        }
    }
}
