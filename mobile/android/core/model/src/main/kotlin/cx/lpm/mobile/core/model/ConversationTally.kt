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
    val calls = work.filter { item -> item.tool?.let { it.todos == null && !it.isThought } == true }
    val tools = calls.mapNotNull { it.tool }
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
    val failed = calls.mapNotNull { item ->
        item.tool?.takeIf { it.state == ConversationTool.State.Failed && !it.retried }
            ?.let { ConversationStep.Call(item, it) }
    }
    val fixed = tools.count { it.retried }
    return ConversationTurnWork(
        turn = turn,
        worked = worked,
        parts = parts,
        rows = rows,
        failed = failed,
        fixed = fixed,
        steps = calls.size
    )
}

/**
 * A turn's items, each failed call that a later run of the same step put right marked
 * [ConversationTool.retried], so it draws as tried again rather than as a failure (the
 * desktop's markRetried).
 */
internal fun markRetried(turn: List<ConversationItem>): List<ConversationItem> =
    turn.mapIndexed { i, item ->
        val call = item.tool
            ?.takeIf { it.state == ConversationTool.State.Failed && !it.retried }
            ?: return@mapIndexed item
        val putRight = turn.subList(i + 1, turn.size).any { later ->
            val tool = later.tool ?: return@any false
            tool.state == ConversationTool.State.Done && tool.what == call.what &&
                tool.subject == call.subject && tool.path == call.path
        }
        if (!putRight) return@mapIndexed item
        item.copy(kind = ConversationItem.Kind.Tool(call.copy(retried = true)))
    }
