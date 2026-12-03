package cx.lpm.mobile.core.model

/** One row of a unified diff, with both sides' line numbers (the desktop's components/diffRows.ts). */
sealed interface ConversationDiffRow {
    enum class Change { Add, Del, Ctx }

    /** Where a hunk starts: its first line, and the code it sits in. */
    data class Hunk(val line: Int, val section: String) : ConversationDiffRow

    /** A line outside any hunk. */
    data class Note(val text: String) : ConversationDiffRow

    data class Code(val change: Change, val text: String, val old: Int?, val new: Int?) :
        ConversationDiffRow

    fun isCode(change: Change): Boolean = this is Code && this.change == change

    companion object {
        /** "⋯ line 38 · export function CheckoutForm". */
        fun hunkLabel(line: Int, section: String): String =
            if (section.isEmpty()) "⋯ line $line" else "⋯ line $line · $section"

        private val header = Regex("""^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$""")

        private val metaPrefixes = listOf(
            "diff --git", "index ", "new file mode", "old mode", "new mode", "deleted file mode",
            "similarity index", "rename from", "rename to", "--- ", "+++ "
        )

        /**
         * A unified diff as rows. A hunk is read for as many lines as its header counts,
         * so a context line that lost its leading space still lands on the right numbers.
         */
        fun parse(diff: String): List<ConversationDiffRow> = buildList {
            var old = 0
            var new = 0
            var oldLeft = 0
            var newLeft = 0
            for (line in diff.split("\n")) {
                val match = header.find(line)
                if (match != null) {
                    val group = { n: Int -> match.groups[n]?.value }
                    old = group(1)?.toIntOrNull() ?: 0
                    oldLeft = group(2)?.toIntOrNull() ?: 1
                    new = group(3)?.toIntOrNull() ?: 0
                    newLeft = group(4)?.toIntOrNull() ?: 1
                    add(Hunk(if (new != 0) new else old, group(5).orEmpty().trim()))
                    continue
                }
                if (oldLeft <= 0 && newLeft <= 0) {
                    if (line.isNotEmpty() &&
                        metaPrefixes.none { line.startsWith(it) }
                    ) {
                        add(Note(line))
                    }
                    continue
                }
                if (line.startsWith("\\")) continue
                val text = line.drop(1)
                when {
                    line.startsWith("+") -> {
                        add(Code(Change.Add, text, null, new))
                        new++
                        newLeft--
                    }

                    line.startsWith("-") -> {
                        add(Code(Change.Del, text, old, null))
                        old++
                        oldLeft--
                    }

                    else -> {
                        add(Code(Change.Ctx, text, old, new))
                        old++
                        new++
                        oldLeft--
                        newLeft--
                    }
                }
            }
        }
    }
}

/** A diff row as drawn: on its own, or among unchanged lines folded until asked for. */
sealed interface ConversationDiffEntry {
    val id: String

    /** A row and its place among the diff's rows. */
    data class Line(val row: ConversationDiffRow, val index: Int)

    data class Row(val line: Line) : ConversationDiffEntry {
        override val id: String get() = "row:${line.index}"
    }

    data class Fold(val fold: Int, val lines: List<Line>) : ConversationDiffEntry {
        override val id: String get() = "fold:$fold"
    }
}

/** How a step's diff folds and marks its changes (the desktop's conversation/diffFold.ts). */
object ConversationDiffFold {
    /** How many unchanged lines stay beside a change. */
    private const val KEEP = 1

    /** Fewer unchanged lines than this aren't worth a fold of their own. */
    private const val MIN_FOLD = 2

    /**
     * The rows with the unchanged lines away from any change folded into one
     * "⋯ 6 unchanged lines" entry: a line stays on each side of a change, and a hunk's
     * edges keep theirs next to the change only.
     */
    fun fold(rows: List<ConversationDiffRow>): List<ConversationDiffEntry> {
        val out = mutableListOf<ConversationDiffEntry>()
        val run = mutableListOf<ConversationDiffEntry.Line>()
        var folds = 0
        fun settle(before: Boolean, after: Boolean) {
            val head = if (before) KEEP else 0
            val tail = if (after) KEEP else 0
            if (run.size - head - tail < MIN_FOLD) {
                run.mapTo(out) { ConversationDiffEntry.Row(it) }
            } else {
                run.subList(0, head).mapTo(out) { ConversationDiffEntry.Row(it) }
                out +=
                    ConversationDiffEntry.Fold(folds++, run.subList(head, run.size - tail).toList())
                run.subList(run.size - tail, run.size).mapTo(out) { ConversationDiffEntry.Row(it) }
            }
            run.clear()
        }
        fun isCode(index: Int) = rows.getOrNull(index) is ConversationDiffRow.Code
        rows.forEachIndexed { index, row ->
            if (row.isCode(ConversationDiffRow.Change.Ctx)) {
                run += ConversationDiffEntry.Line(row, index)
                return@forEachIndexed
            }
            settle(before = isCode(index - run.size - 1), after = row is ConversationDiffRow.Code)
            out += ConversationDiffEntry.Row(ConversationDiffEntry.Line(row, index))
        }
        settle(before = isCode(rows.size - run.size - 1), after = false)
        return out
    }

    private val token = Regex("""[A-Za-z0-9_]+|\s+|[^A-Za-z0-9_\s]""")

    private fun tokens(line: String): List<String> = token.findAll(line).map { it.value }.toList()

    /**
     * Where a removed line and the line that took its place differ, word by word: what's
     * left once their common start and end are taken off, as UTF-16 offsets into each.
     * Nothing when the lines share nothing, which reads better as two whole changed lines.
     */
    fun changedSpans(removed: String, added: String): Pair<IntRange, IntRange>? {
        val a = tokens(removed)
        val b = tokens(added)
        var start = 0
        while (start < a.size && start < b.size && a[start] == b[start]) start++
        var end = 0
        while (end < a.size - start && end < b.size - start &&
            a[a.size - 1 - end] == b[b.size - 1 - end]
        ) {
            end++
        }
        if (start == 0 && end == 0) return null
        if (start + end == a.size && start + end == b.size) return null
        fun at(tokens: List<String>, n: Int) = tokens.take(n).sumOf { it.length }
        return (at(a, start) until at(a, a.size - end)) to (at(b, start) until at(b, b.size - end))
    }

    /**
     * For each changed row that has a partner (the nth line removed and the nth added in
     * one block of changes), the span of it that changed, by its index.
     */
    fun wordChanges(rows: List<ConversationDiffRow>): Map<Int, IntRange> {
        val spans = mutableMapOf<Int, IntRange>()
        var i = 0
        while (i < rows.size) {
            val dels = mutableListOf<Int>()
            val adds = mutableListOf<Int>()
            while (i < rows.size && rows[i].isCode(ConversationDiffRow.Change.Del)) dels += i++
            while (i < rows.size && rows[i].isCode(ConversationDiffRow.Change.Add)) adds += i++
            if (dels.isEmpty() && adds.isEmpty()) {
                i++
                continue
            }
            for (n in 0 until minOf(dels.size, adds.size)) {
                val removed = rows[dels[n]] as? ConversationDiffRow.Code ?: continue
                val added = rows[adds[n]] as? ConversationDiffRow.Code ?: continue
                val (from, to) = changedSpans(removed.text, added.text) ?: continue
                spans[dels[n]] = from
                spans[adds[n]] = to
            }
        }
        return spans
    }
}
