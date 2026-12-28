package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * What a finished turn with no reply to say it came to, under its last entry: how long
 * the agent worked, in seconds, unless its work line says it, and the files it changed.
 */
data class ConversationTurnEnd(
    /** The turn's prompt. */
    val turn: String,
    val worked: Double?,
    val changes: ConversationChanges?,
    /** lpm saved the files before the turn, so it can be undone. */
    val undo: TurnUndo? = null
)

/** The files a turn changed, added up from its edits. */
data class ConversationChanges(val files: List<File>) {
    /**
     * [created]: the turn made it. [edits]: the turn's edits of it, oldest first, whose
     * diffs open under its row. [undone]: what the turn did to it was undone.
     */
    data class File(
        val path: String,
        val name: String,
        val added: Int,
        val removed: Int,
        val created: Boolean = false,
        val edits: List<ConversationItem> = emptyList(),
        val undone: Boolean = false
    )

    val added: Int get() = files.sumOf { it.added }
    val removed: Int get() = files.sumOf { it.removed }

    companion object {
        /**
         * By default only for more than one edit: a single one's line already says it
         * all. [least]: the fewest edits worth adding up.
         */
        fun of(items: List<ConversationItem>, least: Int = 2): ConversationChanges? {
            val edits = items.mapNotNull { item ->
                item.tool?.takeIf {
                    it.what == "edit" && it.state == ConversationTool.State.Done &&
                        it.path.isNotEmpty()
                }?.let { item to it }
            }
            if (edits.size < least) return null
            val undone = items.first().undoneFiles
            val files = edits.groupBy { it.second.path }.map { (path, same) ->
                val tools = same.map { it.second }
                File(
                    path = path,
                    name = tools.first().subject.ifEmpty { path.substringAfterLast('/') },
                    added = tools.sumOf { it.added ?: 0 },
                    removed = tools.sumOf { it.removed ?: 0 },
                    created = tools.first().verb == "Created",
                    edits = same.map { it.first },
                    undone = path in undone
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
 *   line, and commands too once they're over, the way the terminal shows them, while a
 *   subagent gets a card of its own, or a line on one card with the others sent off with it;
 * - a finished turn's work, from its prompt to its answer, folds behind one line, its
 *   neighbouring edits as one; a turn with no reply ends with the files it changed, which
 *   a reply's own line says otherwise;
 * - a turn with no such fold, the live one, folds each run of steps the agent has written
 *   past behind a line of its own ([markOver]);
 * - to-do updates draw as the list they leave: a finished turn's last one where it
 *   happened, while the live turn's newest is pinned under the list ([livePlan]);
 * - a plan put up for approval is a document of its own, kept out of the fold, under
 *   its prompt;
 * - a finished turn's closing words are its reply, which stays out of the fold and
 *   keeps its actions under it, drawn as one entry when written in pieces;
 * - a turn the reader stopped says, at the stop, the to-dos it had done, the files it had
 *   edited and what was next;
 * - a failed call that a later run of the same step in its turn put right is retried,
 *   the live turn's too, so it reads the same everywhere, and one another step worked
 *   after is one the agent got past;
 * - a day divider where the date changes, the first only when it isn't [today], and a
 *   gap where a prompt comes over an hour after what came before;
 * - a rule where this chat and a fork of it part ([ConversationForkPlacer]).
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
    splitAt: String? = null,
    forks: List<ConversationForkMark> = emptyList(),
    unfolded: Set<String> = emptySet()
): List<ConversationRow> {
    val rows = mutableListOf<ConversationRow>()
    val forked = ConversationForkPlacer(forks)
    val marks = dayMarks(zone, today)
    fun draw(
        part: List<ConversationItem>,
        plan: ConversationItem?,
        work: Boolean = false,
        reply: List<ConversationItem>? = null,
        meta: ConversationReplyMeta? = null
    ) = drawn(part, marks, plan, splitAt, Drawn(work, reply, meta))
    val starts = items.indices.filter { it == 0 || items[it].startsTurn }
    var lastAt: Long? = null
    starts.forEachIndexed { n, start ->
        val turn = markSharedNames(
            markFailures(items.subList(start, starts.getOrElse(n + 1) { items.size }))
        )
        val finished = (n < starts.lastIndex || !live) && turn.first().id !in unfolded
        val prompt = turn.first().takeIf { it.startsTurn }
        forked.before(turn).mapTo(rows) { ConversationRow.Fork(it) }
        val promptAt = prompt?.at
        val before = lastAt
        if (prompt != null && promptAt != null && before != null) {
            val away = promptAt - before
            if (away >= GAP_MS && localDay(promptAt, zone) == localDay(before, zone)) {
                rows += ConversationRow.Gap((away / HOUR_MS).toInt(), prompt.id)
            }
        }
        val plan = if (finished) turn.lastOrNull { it.isPlan } else null
        val reply = if (finished) closingWords(turn) else null
        val recap = if (finished) ConversationStopRecap.of(turn) else null
        // A prompt sent while a step runs starts a turn of its own: the step went on into
        // it, so its start is no end to time the turn before by.
        val ranOn = n < starts.lastIndex && turn.last().tool != null
        val worked = if (prompt != null && !ranOn) workedOf(turn) else null
        val fold = if (prompt != null && finished) foldOf(turn) else null
        // A stopped turn's recap says the files it changed, so its reply's line needn't.
        val meta = reply?.let {
            ConversationReplyMeta.of(
                prompt,
                it,
                turn,
                worked,
                files = recap == null,
                workLine = fold != null
            )
        }
        if (prompt != null && fold != null) {
            val proposals = turn.subList(1, fold).filter { it.tool?.plan != null }
            val work = turn.subList(1, fold).filter { it.tool?.plan == null }
            rows += draw(turn.subList(0, 1), plan)
            rows += draw(proposals, plan)
            val inner = draw(work, plan, work = true)
            rows += ConversationRow.Work(tally(prompt.id, worked, work, inner))
            rows += draw(turn.subList(fold, turn.size), plan, reply = reply, meta = meta)
        } else {
            rows += markOver(draw(turn, plan, reply = reply, meta = meta))
        }
        if (recap != null) {
            val at = rows.indexOfLast { it.id == recap.notice.id }
            if (at >= 0) rows[at] = ConversationRow.Stopped(recap.notice, recap)
        }
        if (finished && reply == null && recap == null) {
            turnEnd(
                turn,
                worked.takeIf {
                    fold == null
                }
            )?.let { rows += ConversationRow.TurnEnd(it) }
        }
        lastAt = turn.lastOrNull { it.at != null }?.at ?: lastAt
    }
    forked.rest().mapTo(rows) { ConversationRow.Fork(it) }
    return rows
}

/**
 * The to-do list the live turn last left, pinned under the list while the agent works on
 * it; none once it emptied the list.
 */
fun ConversationRow.Companion.livePlan(items: List<ConversationItem>): List<ConversationTodo>? {
    for (item in items.asReversed()) {
        if (item.startsTurn) return null
        item.tool?.todos?.let { return it.ifEmpty { null } }
    }
    return null
}

/** The row of the reply the last turn ended on; null when it left none. */
fun ConversationRow.Companion.lastReply(rows: List<ConversationRow>): String? {
    for (row in rows.asReversed()) {
        if (row is ConversationRow.Reply) return row.id
        if (row is ConversationRow.Entry && row.item.startsTurn) return null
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

/**
 * The run of calls drawn as one line once it holds more than one that a thought doesn't
 * join: reads and searches, commands that are over (one still running keeps its own line,
 * with its clock and what it prints), or a finished turn's edits.
 */
private enum class Batch {
    Lookups,
    Commands,
    Edits;

    fun step(items: List<ConversationItem>): ConversationStep = when (this) {
        Lookups -> ConversationStep.Lookups(items)
        Commands -> ConversationStep.Commands(items)
        Edits -> ConversationStep.Edits(items)
    }

    companion object {
        /** A thought between reads or commands stays in their run rather than breaking it up. */
        fun of(tool: ConversationTool, open: Batch?, work: Boolean): Batch? = when {
            tool.isLookup -> Lookups
            tool.isCommand -> Commands
            work && tool.what == "edit" && tool.state == ConversationTool.State.Done -> Edits
            tool.isThought && open != Edits -> open
            else -> null
        }
    }
}

/**
 * How a part of a turn draws: [work] is a finished turn's work, whose neighbouring edits
 * draw as one line; [reply] its closing words, with [meta] what the turn ran on.
 */
private class Drawn(
    val work: Boolean,
    val reply: List<ConversationItem>?,
    val meta: ConversationReplyMeta?
)

private fun drawn(
    part: List<ConversationItem>,
    dayOf: (ConversationItem) -> LocalDate?,
    plan: ConversationItem?,
    splitAt: String?,
    how: Drawn
): List<ConversationRow> = buildList {
    val last = how.reply?.lastOrNull()
    val lead = how.reply?.dropLast(1).orEmpty()
    val run = mutableListOf<ConversationStep>()
    var batch: Batch? = null
    val batched = mutableListOf<ConversationItem>()
    // The subagents sent off since an entry of any other kind.
    var agents = emptyList<ConversationRow.Agent>()
    fun settle() {
        val kind = batch ?: return
        if (batched.count { it.tool?.isThought == false } > 1) {
            run += kind.step(batched.toList())
        } else {
            batched.forEach { call -> call.tool?.let { run += ConversationStep.Call(call, it) } }
        }
        batched.clear()
        batch = null
    }
    fun flush() {
        settle()
        if (run.isNotEmpty()) add(ConversationRow.Steps(run.toList()))
        run.clear()
    }
    for (item in part) {
        if (item.id == splitAt) flush()
        val day = dayOf(item)
        if (day != null) {
            flush()
            add(ConversationRow.Day(day, item.id))
        }
        val sentWith = if (day == null && item.id != splitAt) agents else emptyList()
        agents = emptyList()
        val tool = item.tool
        val todos = tool?.todos
        val agent = tool?.agent
        val proposed = tool?.plan
        when {
            tool == null -> {
                flush()
                if (item === last) {
                    add(ConversationRow.Reply(item, lead, how.meta))
                } else if (lead.none { it === item }) {
                    add(ConversationRow.Entry(item))
                }
            }

            proposed != null -> {
                flush()
                add(ConversationRow.Proposal(item, tool, proposed))
            }

            todos != null -> if (item === plan && todos.isNotEmpty()) {
                flush()
                add(ConversationRow.Plan(item.id, todos))
            }

            agent != null -> {
                flush()
                agents = sentWith + ConversationRow.Agent(item, tool, agent)
                if (sentWith.isNotEmpty()) removeAt(lastIndex)
                add(agents.singleOrNull() ?: ConversationRow.Agents(agents))
            }

            else -> {
                val kind = Batch.of(tool, batch, how.work)
                if (kind != batch) settle()
                if (kind != null) {
                    batch = kind
                    batched += item
                } else {
                    run += ConversationStep.Call(item, tool)
                }
            }
        }
    }
    flush()
}

/** A turn's closing words: the run of text that ends with its last. */
private fun closingWords(turn: List<ConversationItem>): List<ConversationItem>? {
    val last = turn.indexOfLast { it.kind is ConversationItem.Kind.Text }
    if (last == -1) return null
    var first = last
    while (first > 0 && turn[first - 1].kind is ConversationItem.Kind.Text) first--
    return turn.subList(first, last + 1)
}

/**
 * Where a finished turn's answer starts: its work runs from the prompt to its closing
 * words, the run of text that ends with its last, or to its last step when it ended
 * without any. The agent often writes those words in more than one piece, the summary
 * usually first. Only work with a step in it, and more than one entry, folds.
 */
private fun foldOf(turn: List<ConversationItem>): Int? {
    val answer = turn.indices.lastOrNull {
        it > 0 && turn[it].kind is ConversationItem.Kind.Text
    }?.let { last ->
        var first = last
        while (first > 1 && turn[first - 1].kind is ConversationItem.Kind.Text) first--
        first
    }
    val end = answer ?: (turn.indexOfLast { it.tool != null } + 1)
    if (end <= 1) return null
    val work = turn.subList(1, end)
    return end.takeIf { work.size > 1 && work.any { it.tool?.isThought == false } }
}

/** Seconds from a turn's first entry to its last, when that's a second or more. */
private fun workedOf(turn: List<ConversationItem>): Double? {
    val start = turn.firstOrNull()?.at ?: return null
    val end = turn.last().at ?: return null
    return ((end - start) / 1000.0).takeIf { it >= 1 }
}

private fun turnEnd(turn: List<ConversationItem>, worked: Double?): ConversationTurnEnd? {
    val prompt = turn.firstOrNull()?.takeIf { it.startsTurn && turn.size > 1 } ?: return null
    val changes = ConversationChanges.of(turn)
    val undo = TurnUndo.of(prompt) { ConversationRewind.editedPaths(turn, changes) }
    // The stop it ends on says how long it took.
    val stopped = (turn.last().kind as? ConversationItem.Kind.Notice)?.notice ==
        ConversationNoticeKind.Interrupted
    val took = worked.takeUnless { stopped }
    if (took == null && changes == null && undo == null) return null
    return ConversationTurnEnd(prompt.id, took, changes, undo)
}
