package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationDiffRow.Change

/**
 * The code a dialog shows, as Claude draws an edit or a new file: under its title ("Edit
 * file") and path, each line with its number, a changed one marked − or +. A removed line
 * has its number from before, the others from after (the desktop's agentDialogCode.ts).
 */
data class AgentDialogCode(
    val path: String,
    val rows: List<ConversationDiffRow>,
    /** A new file's lines, shown whole rather than as a change. */
    val whole: Boolean,
    /** What the dialog says under them. */
    val after: List<String>
) {
    /** The words that changed within a line, by its row. */
    val words: Map<Int, IntRange> =
        if (whole) emptyMap() else ConversationDiffFold.wordChanges(rows)

    enum class FileAsk { Edit, Create, Overwrite }

    companion object {
        // Claude's own titles over a file it wants to change, and its question under one
        // whose title scrolled out of the rows read.
        private val title = Regex("(Edit|Create|Overwrite) file", RegexOption.IGNORE_CASE)
        private val asks = Regex(
            "^Do you want to (make this edit to|create|overwrite) (?:(.+)\\?$)?",
            RegexOption.IGNORE_CASE
        )

        // An edit's line: its number, then − or + when it changed. A new file's has no mark.
        private val marked = Regex("(\\d+) ([-−+ ])(.*)")
        private val plain = Regex("(\\d+)(?: (.*))?")
        private val numbered = Regex("^\\d+(?: |$)")

        /** What Claude's question asks to do to a file; null when it's about none. */
        fun fileAsked(question: String): FileAsk? =
            when (asks.find(question)?.groupValues?.get(1)?.lowercase()) {
                null -> null
                "create" -> FileAsk.Create
                "overwrite" -> FileAsk.Overwrite
                else -> FileAsk.Edit
            }

        fun read(lines: List<String>, question: String): AgentDialogCode? {
            val top = lines.indexOfFirst(title::matches)
            val first = lines.indices.firstOrNull {
                it > top && numbered.containsMatchIn(lines[it])
            } ?: return null
            val asked = asks.find(question)
            val kind = (if (top >= 0) title.matchEntire(lines[top]) else asked)
                ?.groupValues?.get(1) ?: return null
            val named = if (top >= 0) lines.subList(top + 1, first).joinToString("") else ""
            val path = named.ifEmpty {
                asked?.groupValues?.get(2).orEmpty()
            }.ifEmpty { return null }
            val whole = kind.equals("create", ignoreCase = true)
            val rows = mutableListOf<ConversationDiffRow>()
            var last = first
            var next: Int? = null
            for (i in first until lines.size) {
                if (!numbered.containsMatchIn(lines[i])) continue
                // The lines between two numbered ones are a long line's rest, wrapped.
                for (j in last + 1 until i) {
                    val above = rows.lastOrNull() as? ConversationDiffRow.Code ?: continue
                    rows += ConversationDiffRow.Code(above.change, lines[j], null, null)
                }
                val row = (if (whole) plainRow(lines[i]) else markedRow(lines[i])) ?: return null
                row.new?.let { number ->
                    if (number > (next ?: number)) rows += ConversationDiffRow.Hunk(number, "")
                    next = number + 1
                }
                rows += row
                last = i
            }
            return AgentDialogCode(path, rows, whole, lines.drop(last + 1))
        }

        private fun markedRow(line: String): ConversationDiffRow.Code? {
            line.toIntOrNull()?.let { return ConversationDiffRow.Code(Change.Ctx, "", null, it) }
            val (digits, sign, text) = marked.matchEntire(line)?.destructured ?: return null
            val number = digits.toIntOrNull() ?: return null
            return when (sign) {
                "+" -> ConversationDiffRow.Code(Change.Add, text, null, number)
                " " -> ConversationDiffRow.Code(Change.Ctx, text, null, number)
                else -> ConversationDiffRow.Code(Change.Del, text, number, null)
            }
        }

        private fun plainRow(line: String): ConversationDiffRow.Code? {
            val (digits, text) = plain.matchEntire(line)?.destructured ?: return null
            return digits.toIntOrNull()?.let {
                ConversationDiffRow.Code(Change.Ctx, text, null, it)
            }
        }
    }
}
