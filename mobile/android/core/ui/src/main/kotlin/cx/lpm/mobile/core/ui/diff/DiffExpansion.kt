package cx.lpm.mobile.core.ui.diff

/**
 * [diff] with the lines [opened] (numbered as in the old file) back in, read from [file],
 * the new version's lines: a diff again, so they parse, color and take comments as its own
 * lines do. Null when the file isn't the one the diff is of.
 */
fun expandDiff(diff: String, file: List<String>, opened: List<IntRange>): String? {
    val hunks = hunks(diff)
    if (hunks.isEmpty() || !hunks.all { it.matches(file) }) return null
    val out = Expansion(file, opened.sortedBy { it.first })
    var old = 1
    var new = 1
    for (hunk in hunks) {
        out.reveal(old, hunk.old, new - old)
        out.add(hunk)
        old = hunk.oldEnd
        new = hunk.newEnd
    }
    out.reveal(old, file.size + 1 - (new - old), new - old)
    return out.text
}

/** A file's text as the lines a diff counts. */
fun fileLines(text: String): List<String> {
    val lines = text.replace("\r\n", "\n").split("\n")
    // What the newline ending the last line leaves behind isn't a line.
    return if (lines.last().isEmpty()) lines.dropLast(1) else lines
}

/** [old] and [new] are the first line it covers in each version of the file. */
private data class RawHunk(
    val old: Int,
    val new: Int,
    val lines: List<String>,
    val context: String = "",
    /** Only lines put back so far, none of the diff's own. */
    val revealed: Boolean = false
) {
    val oldEnd: Int get() = old + lines.count { !it.startsWith("+") }
    val newEnd: Int get() = new + lines.count { !it.startsWith("-") }

    val text: String
        get() {
            fun range(start: Int, end: Int) =
                "${if (end > start) start else start - 1},${end - start}"
            val header = "@@ -${range(old, oldEnd)} +${range(new, newEnd)} @@"
            return (listOf("$header $context".trimEnd()) + lines).joinToString("\n")
        }

    fun matches(file: List<String>): Boolean {
        val own = lines.filterNot { it.startsWith("-") }.map { it.substring(1) }
        val at = new - 1
        if (at < 0 || at + own.size > file.size) return own.isEmpty()
        return own == file.subList(at, at + own.size)
    }
}

private fun hunks(diff: String): List<RawHunk> {
    val raw = fileLines(diff)
    val out = mutableListOf<Pair<HunkHeader, MutableList<String>>>()
    raw.forEachIndexed { i, line ->
        if (line.startsWith("@@")) {
            out += parseHunkHeader(line) to mutableListOf()
        } else if (out.isNotEmpty() && !line.startsWith("\\") && !isFileHeader(raw, i)) {
            val own = line.startsWith("+") || line.startsWith("-") || line.startsWith(" ")
            out.last().second += if (own) line else " $line"
        }
    }
    // A side with no lines names the line before the hunk, not its first.
    return out.map { (header, lines) ->
        val hunk = RawHunk(header.oldStart, header.newStart, lines, header.context)
        hunk.copy(
            old = if (hunk.oldEnd == hunk.old) hunk.old + 1 else hunk.old,
            new = if (hunk.newEnd == hunk.new) hunk.new + 1 else hunk.new
        )
    }
}

private class Expansion(private val file: List<String>, private val opened: List<IntRange>) {
    private val out = mutableListOf<RawHunk>()

    val text: String get() = out.joinToString("\n") { it.text }

    /** Puts back the lines in both [opened] and [from] until [to]. */
    fun reveal(from: Int, to: Int, shift: Int) {
        var next = from
        for (range in opened) {
            val first = maxOf(range.first, next)
            val end = minOf(range.last + 1, to)
            if (first >= end || first + shift < 1 || end + shift - 1 > file.size) continue
            val lines = file.subList(first + shift - 1, end + shift - 1).map { " $it" }
            add(RawHunk(first, first + shift, lines, revealed = true))
            next = end
        }
    }

    /** Adds [hunk], joined to the one before when nothing is left between them. */
    fun add(hunk: RawHunk) {
        val last = out.lastOrNull()
        if (last == null || last.oldEnd != hunk.old || last.newEnd != hunk.new) {
            out += hunk
            return
        }
        // Its function is named over the lines put back above it, unless it's in them.
        val names = last.revealed && hunk.context.isNotEmpty() &&
            last.lines.none { hunk.context in it }
        out[out.lastIndex] = last.copy(
            lines = last.lines + hunk.lines,
            context = if (names) hunk.context else last.context,
            revealed = last.revealed && hunk.revealed
        )
    }
}
