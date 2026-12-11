package cx.lpm.mobile.core.model

/**
 * Where a code block starts and ends, as the desktop reads it (iOS `MarkdownFence`): more
 * marks than three let a block hold fences of its own.
 */
object MarkdownFence {
    /**
     * The marks of a fence line, "```" or longer, and null for any other line: code in
     * backticks that opens a sentence is no fence.
     */
    fun marks(line: String): String? {
        val mark = line.firstOrNull()?.takeIf { it == '`' || it == '~' } ?: return null
        val marks = line.takeWhile { it == mark }
        val inline = mark == '`' && line.indexOf('`', marks.length) >= 0
        return marks.takeIf { it.length >= MIN_MARKS && !inline }
    }

    /** Whether [line] ends the block that [marks] opened. */
    fun closes(line: String, marks: String): Boolean =
        line.startsWith(marks) && line.all { it == marks.first() }

    private const val MIN_MARKS = 3
}
