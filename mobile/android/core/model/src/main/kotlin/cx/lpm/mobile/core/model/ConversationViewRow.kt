package cx.lpm.mobile.core.model

/**
 * A [row] as the reader's view of the chat draws it (the desktop's conversation/viewRows.ts):
 * [inWork] under its turn's work line, beside the line down from it, and [joins] on steps
 * cut from a longer run.
 */
data class ConversationViewRow(
    val row: ConversationRow,
    val inWork: Boolean = false,
    val joins: ConversationStepJoins? = null
) {
    val id: String get() = row.id
}

/** Whether more of the run some steps were cut from is right [above] or [below] them. */
data class ConversationStepJoins(val above: Boolean = false, val below: Boolean = false)

/** Said rather than done: what the focus view shows. */
val ConversationItem.isSaid: Boolean get() = tool == null

/**
 * The chat's rows as the reader's view of it draws them. What's drawn of a row that hasn't
 * changed is the same as before, so an entry coming in redraws only the rows it changed.
 * [gist] is a thought's first sentence.
 */
class ConversationViewRows(private val gist: (ConversationTool) -> String?) {
    private var cut = mapOf<String, Cut>()
    private var mode: ConversationViewMode? = null

    private class Cut(val row: ConversationRow, val rows: List<ConversationViewRow>)

    /**
     * [rows] as [mode] draws them, with the turns' work the reader [opened], or in the
     * detailed view [shut]:
     * - normal: as they are;
     * - focus: without the agent's work. A turn's work opened from elsewhere, such as on
     *   the way to a pinned message in it, shows until it's shut;
     * - detailed: a turn's work under its line, and each step, a row of its own, so only
     *   those near the screen are drawn. Work the reader shut is one line.
     */
    fun of(
        rows: List<ConversationRow>,
        mode: ConversationViewMode,
        opened: Set<String> = emptySet(),
        shut: Set<String> = emptySet()
    ): List<ConversationViewRow> {
        if (mode != this.mode) cut = emptyMap()
        this.mode = mode
        return when (mode) {
            ConversationViewMode.Normal -> rows.map { ConversationViewRow(it) }

            ConversationViewMode.Focus -> kept(
                rows.filter { if (it is ConversationRow.Work) it.id in opened else it.isSaid }
            ) { listOf(ConversationViewRow(it.withItsTime())) }

            ConversationViewMode.Detailed -> kept(rows, ::stepByStep).without(shut)
        }
    }

    /** Without what's under the work lines in [shut]. */
    private fun List<ConversationViewRow>.without(shut: Set<String>): List<ConversationViewRow> {
        if (shut.isEmpty()) return this
        var hidden = false
        return filter { drawn ->
            if (!drawn.inWork) hidden = drawn.row is ConversationRow.Work && drawn.id in shut
            !drawn.inWork || !hidden
        }
    }

    private fun kept(
        rows: List<ConversationRow>,
        draw: (ConversationRow) -> List<ConversationViewRow>
    ): List<ConversationViewRow> {
        val before = cut
        val now = LinkedHashMap<String, Cut>(rows.size)
        val drawn = ArrayList<ConversationViewRow>(rows.size)
        for (row in rows) {
            val was = before[row.id]
            val made = if (was != null && was.row === row) was else Cut(row, draw(row).like(was))
            now[row.id] = made
            drawn += made.rows
        }
        cut = now
        return drawn
    }

    private fun List<ConversationViewRow>.like(was: Cut?): List<ConversationViewRow> {
        if (was == null) return this
        val before = was.rows.associateBy { it.id }
        return map { row -> before[row.id]?.takeIf { it == row } ?: row }
    }

    private fun stepByStep(row: ConversationRow): List<ConversationViewRow> = when (row) {
        is ConversationRow.Work -> listOf(ConversationViewRow(row)) +
            row.work.rows.flatMap(::stepByStep).map { it.copy(inWork = true) }

        is ConversationRow.Steps -> {
            val calls = row.steps.flatMap { step ->
                step.items.mapNotNull { item ->
                    item.tool?.let { ConversationStep.Call(item, it) }
                }
            }
            val lines = ConversationStepLine.of(calls, gist)
            lines.mapIndexed { at, line ->
                ConversationViewRow(
                    ConversationRow.Steps(listOfNotNull(line.thought, line.step)),
                    joins = ConversationStepJoins(above = at > 0, below = at < lines.lastIndex)
                )
            }
        }

        else -> listOf(ConversationViewRow(row))
    }
}

private val ConversationRow.isSaid: Boolean
    get() = when (this) {
        is ConversationRow.Work, is ConversationRow.Steps, is ConversationRow.Agent,
        is ConversationRow.Agents, is ConversationRow.Plan -> false

        is ConversationRow.Entry -> item.isSaid

        else -> true
    }

/** With no work line over it, the reply's own says how long the turn took. */
private fun ConversationRow.withItsTime(): ConversationRow =
    if (this is ConversationRow.Reply && meta?.workLine == true) {
        copy(meta = meta.copy(workLine = false))
    } else {
        this
    }

/** The first entry the row shows; null for a line between turns. */
private val ConversationRow.entry: String?
    get() = when (this) {
        is ConversationRow.Entry -> item.id

        is ConversationRow.Stopped -> item.id

        is ConversationRow.Agent -> item.id

        is ConversationRow.Proposal -> item.id

        is ConversationRow.Reply -> (lead.firstOrNull() ?: item).id

        is ConversationRow.Agents -> agents.first().item.id

        is ConversationRow.Plan -> id

        is ConversationRow.Steps -> steps.first().items.first().id

        is ConversationRow.Work -> work.rows.firstNotNullOfOrNull { it.entry }

        is ConversationRow.Day, is ConversationRow.Gap, is ConversationRow.TurnEnd,
        is ConversationRow.Fork -> null
    }

/**
 * The row [entry] is in: the innermost, since a turn's work line holds what's drawn under
 * it too.
 */
fun List<ConversationViewRow>.holder(entry: String): ConversationViewRow? =
    lastOrNull { it.row.holds(entry) }

/**
 * The row [entry] is in, or the next one down when this view of the chat, all of which is
 * [rows], leaves it out.
 */
fun List<ConversationViewRow>.rowAt(entry: String, rows: List<ConversationRow>): String? {
    holder(entry)?.let { return it.id }
    val from = rows.indexOfFirst { it.holds(entry) }
    if (from < 0) return null
    val ids = mapTo(HashSet()) { it.id }
    return rows.drop(from).firstOrNull { it.id in ids }?.id
}

/** Where the reader is in these once row [id] of what was drawn before, [was], has gone. */
fun List<ConversationViewRow>.standIn(
    id: String,
    was: List<ConversationViewRow>,
    rows: List<ConversationRow>
): String? {
    if (any { it.id == id }) return id
    val entry = was.firstOrNull { it.id == id }?.row?.entry
    return entry?.let { rowAt(it, rows) } ?: lastOrNull()?.id
}

/**
 * What pins are placed in. In the focus view that's all of [rows], since a message in work
 * it leaves out is gone to by opening that work. In the detailed view it's the rows drawn,
 * each message in its own rather than its turn's work line.
 */
fun List<ConversationViewRow>.pinnable(
    rows: List<ConversationRow>,
    mode: ConversationViewMode
): List<ConversationRow> = when (mode) {
    ConversationViewMode.Normal, ConversationViewMode.Focus -> rows

    ConversationViewMode.Detailed -> mapIndexed { at, drawn ->
        val row = drawn.row
        if (row is ConversationRow.Work && getOrNull(at + 1)?.inWork == true) {
            ConversationRow.Work(row.work.copy(rows = emptyList()))
        } else {
            row
        }
    }
}
