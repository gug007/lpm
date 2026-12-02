package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * What a finished turn came to, under its last entry: how long the agent worked, in
 * seconds, and the files it changed.
 */
data class ConversationTurnEnd(
    /** The turn's prompt. */
    val turn: String,
    val worked: Double?,
    val changes: ConversationChanges?
)

/** The files a turn changed, added up from its edits. */
data class ConversationChanges(val files: List<File>) {
    data class File(val path: String, val name: String, val added: Int, val removed: Int)

    val added: Int get() = files.sumOf { it.added }
    val removed: Int get() = files.sumOf { it.removed }

    companion object {
        /** Only for more than one edit: a single one's line already says it all. */
        fun of(items: List<ConversationItem>): ConversationChanges? {
            val edits = items.mapNotNull { it.tool }.filter {
                it.what == "edit" && it.state == ConversationTool.State.Done && it.path.isNotEmpty()
            }
            if (edits.size <= 1) return null
            val files = edits.groupBy { it.path }.map { (path, same) ->
                File(
                    path = path,
                    name = same.first().subject.ifEmpty { path.substringAfterLast('/') },
                    added = same.sumOf { it.added ?: 0 },
                    removed = same.sumOf { it.removed ?: 0 }
                )
            }
            return ConversationChanges(files)
        }
    }
}

/**
 * The rows for [items], oldest first. The last turn counts as finished only once the
 * agent isn't [live]. Days are [zone]'s, the first one shown only when it isn't [today].
 */
fun ConversationRow.Companion.rows(
    items: List<ConversationItem>,
    live: Boolean = false,
    zone: ZoneId = ZoneId.systemDefault(),
    today: LocalDate = LocalDate.now(zone)
): List<ConversationRow> = buildList {
    val run = mutableListOf<ConversationItem>()
    var turn = 0
    var lastDay: LocalDate? = null
    fun flush() {
        if (run.size > 1) {
            add(ConversationRow.Lookups(run.toList()))
        } else {
            run.forEach { add(ConversationRow.Entry(it)) }
        }
        run.clear()
    }
    fun close(end: Int) {
        turnEnd(items.subList(turn, end))?.let { add(ConversationRow.TurnEnd(it)) }
    }
    items.forEachIndexed { index, item ->
        if (item.isPrompt && index > turn) {
            flush()
            close(index)
            turn = index
        }
        item.at?.let { at ->
            val day = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
            if (day != lastDay && (lastDay != null || day != today)) {
                flush()
                add(ConversationRow.Day(day, item.id))
            }
            lastDay = day
        }
        if (item.tool?.isLookup == true) {
            run += item
        } else {
            flush()
            add(ConversationRow.Entry(item))
        }
    }
    flush()
    if (!live) close(items.size)
}

private fun turnEnd(items: List<ConversationItem>): ConversationTurnEnd? {
    val prompt = items.firstOrNull()?.takeIf { it.isPrompt && items.size > 1 } ?: return null
    val start = prompt.at
    val last = items.last().at
    val worked = if (start != null && last != null) {
        ((last - start) / 1000.0).takeIf { it >= 1 }
    } else {
        null
    }
    val changes = ConversationChanges.of(items)
    if (worked == null && changes == null) return null
    return ConversationTurnEnd(prompt.id, worked, changes)
}
