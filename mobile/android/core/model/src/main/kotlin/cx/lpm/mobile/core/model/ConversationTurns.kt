package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * What a finished turn came to, under its last entry: how long the agent worked, in
 * seconds, unless its work line says it, and the files it changed.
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

/** A prompt this long after what came before is a new sitting. */
private const val GAP_MS = 60 * 60_000L
private const val HOUR_MS = 60 * 60_000L

private val ConversationItem.isPlan: Boolean get() = tool?.todos != null

/**
 * The rows for [items], oldest first, as the desktop draws them (`rows.ts`):
 * - neighbouring steps share one card, reads and searches among them folding into one
 *   line, and a subagent gets a card of its own;
 * - a finished turn's work, from its prompt to its answer, folds behind one line, and
 *   the turn ends with the files it changed;
 * - to-do updates draw as the list they leave: a finished turn's last one where it
 *   happened, while the live turn's newest is pinned under the list ([livePlan]);
 * - a day divider where the date changes, the first only when it isn't [today], and a
 *   gap where a prompt comes over an hour after what came before.
 *
 * The last turn counts as finished only once the agent isn't [live]. A run of steps
 * breaks at [splitAt], so the reader's "New" divider can go between two. Days are
 * [zone]'s.
 */
fun ConversationRow.Companion.rows(
    items: List<ConversationItem>,
    live: Boolean = false,
    zone: ZoneId = ZoneId.systemDefault(),
    today: LocalDate = LocalDate.now(zone),
    splitAt: String? = null
): List<ConversationRow> {
    val rows = mutableListOf<ConversationRow>()
    val marks = dayMarks(zone, today)
    fun draw(part: List<ConversationItem>, plan: ConversationItem?) =
        drawn(part, marks, plan, splitAt)
    val starts = items.indices.filter { it == 0 || items[it].isPrompt }
    var lastAt: Long? = null
    starts.forEachIndexed { n, start ->
        val turn = items.subList(start, starts.getOrElse(n + 1) { items.size })
        val finished = n < starts.lastIndex || !live
        val prompt = turn.first().takeIf { it.isPrompt }
        val promptAt = prompt?.at
        val before = lastAt
        if (prompt != null && promptAt != null && before != null) {
            val away = promptAt - before
            if (away >= GAP_MS && localDay(promptAt, zone) == localDay(before, zone)) {
                rows += ConversationRow.Gap((away / HOUR_MS).toInt(), prompt.id)
            }
        }
        val plan = if (finished) turn.lastOrNull { it.isPlan } else null
        val fold = if (prompt != null && finished) foldOf(turn) else null
        if (prompt != null && fold != null) {
            val work = turn.subList(1, fold)
            rows += draw(turn.subList(0, 1), plan)
            val calls = work.mapNotNull { it.tool }.filter { it.todos == null }
            val edited = calls.filter {
                it.what == "edit" && it.state == ConversationTool.State.Done && it.path.isNotEmpty()
            }
            rows += ConversationRow.Work(
                ConversationTurnWork(
                    turn = prompt.id,
                    worked = workedOf(turn),
                    steps = calls.size,
                    edited = edited.map { it.path }.toSet().size,
                    ran = calls.count { it.what == "run" },
                    rows = draw(work, plan)
                )
            )
            rows += draw(turn.subList(fold, turn.size), plan)
        } else {
            rows += draw(turn, plan)
        }
        if (finished) {
            turnEnd(turn, folded = fold != null)?.let { rows += ConversationRow.TurnEnd(it) }
        }
        lastAt = turn.lastOrNull { it.at != null }?.at ?: lastAt
    }
    return rows
}

/** The to-do list the live turn last left, pinned under the list while the agent works on it. */
fun ConversationRow.Companion.livePlan(items: List<ConversationItem>): List<ConversationTodo>? {
    for (item in items.asReversed()) {
        if (item.isPrompt) return null
        item.tool?.todos?.let { return it }
    }
    return null
}

private fun localDay(at: Long, zone: ZoneId): LocalDate =
    Instant.ofEpochMilli(at).atZone(zone).toLocalDate()

/** Where a day starts: the first one only when it isn't [today]. */
private fun dayMarks(zone: ZoneId, today: LocalDate): (ConversationItem) -> LocalDate? {
    var lastDay: LocalDate? = null
    return { item ->
        item.at?.let { at ->
            val day = localDay(at, zone)
            val starts = day != lastDay && (lastDay != null || day != today)
            lastDay = day
            day.takeIf { starts }
        }
    }
}

private fun drawn(
    part: List<ConversationItem>,
    dayOf: (ConversationItem) -> LocalDate?,
    plan: ConversationItem?,
    splitAt: String?
): List<ConversationRow> = buildList {
    val run = mutableListOf<ConversationStep>()
    val lookups = mutableListOf<ConversationItem>()
    fun settle() {
        if (lookups.size > 1) {
            run += ConversationStep.Lookups(lookups.toList())
        } else {
            lookups.forEach { call -> call.tool?.let { run += ConversationStep.Call(call, it) } }
        }
        lookups.clear()
    }
    fun flush() {
        settle()
        if (run.isNotEmpty()) add(ConversationRow.Steps(run.toList()))
        run.clear()
    }
    for (item in part) {
        if (item.id == splitAt) flush()
        dayOf(item)?.let { day ->
            flush()
            add(ConversationRow.Day(day, item.id))
        }
        val tool = item.tool
        val todos = tool?.todos
        val agent = tool?.agent
        when {
            tool == null -> {
                flush()
                add(ConversationRow.Entry(item))
            }

            todos != null -> if (item === plan) {
                flush()
                add(ConversationRow.Plan(item, todos))
            }

            agent != null -> {
                flush()
                add(ConversationRow.Agent(item, tool, agent))
            }

            tool.isLookup -> lookups += item

            else -> {
                settle()
                run += ConversationStep.Call(item, tool)
            }
        }
    }
    flush()
}

/**
 * Where a finished turn's answer starts: its work runs from the prompt to its last
 * words, or to its last step when it ended without any. Only work with a step in it,
 * and more than one entry, folds.
 */
private fun foldOf(turn: List<ConversationItem>): Int? {
    val answer = turn.indices.lastOrNull { it > 0 && turn[it].kind is ConversationItem.Kind.Text }
    val end = answer ?: (turn.indexOfLast { it.tool != null } + 1)
    if (end <= 1) return null
    val work = turn.subList(1, end)
    return end.takeIf { work.size > 1 && work.any { it.tool != null } }
}

private fun workedOf(turn: List<ConversationItem>): Double? {
    val start = turn.firstOrNull()?.at ?: return null
    val end = turn.last().at ?: return null
    return ((end - start) / 1000.0).takeIf { it >= 1 }
}

private fun turnEnd(turn: List<ConversationItem>, folded: Boolean): ConversationTurnEnd? {
    val prompt = turn.firstOrNull()?.takeIf { it.isPrompt && turn.size > 1 } ?: return null
    val worked = if (folded) null else workedOf(turn)
    val changes = ConversationChanges.of(turn)
    if (worked == null && changes == null) return null
    return ConversationTurnEnd(prompt.id, worked, changes)
}
