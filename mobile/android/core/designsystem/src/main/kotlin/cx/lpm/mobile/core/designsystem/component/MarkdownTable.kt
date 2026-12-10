package cx.lpm.mobile.core.designsystem.component

/**
 * A pipe table (iOS `MarkdownTable`): its header's cells, how each column is aligned,
 * and its rows, each as many cells as the header has.
 */
data class MarkdownTable(
    val header: List<String>,
    val aligns: List<Align>,
    val rows: List<List<String>> = emptyList()
) {
    enum class Align { Leading, Center, Trailing }

    /**
     * The table with [line] as its next row, padded or cut to its columns; null when
     * the line has no cells, which ends the table.
     */
    fun adding(line: String): MarkdownTable? {
        val cells = cells(line) ?: return null
        return copy(rows = rows + listOf(List(header.size) { cells.getOrElse(it) { "" } }))
    }

    companion object {
        /**
         * The table a row of cells opens when the line under it is its delimiter row,
         * one `---`, `:--`, `--:` or `:-:` a column.
         */
        fun opening(header: String, delimiter: String): MarkdownTable? {
            val aligns = aligns(delimiter) ?: return null
            val cells = cells(header) ?: return null
            return if (cells.size == aligns.size) MarkdownTable(cells, aligns) else null
        }

        /** A line's cells, split at its pipes but not at an escaped `\|`; null for a line without one. */
        fun cells(line: String): List<String>? {
            var body = line.trim(' ', '\t')
            if ('|' !in body) return null
            if (body.startsWith("|")) body = body.drop(1)
            if (body.endsWith("|") && !body.endsWith("\\|")) body = body.dropLast(1)
            val cells = mutableListOf<String>()
            val cell = StringBuilder()
            var escaped = false
            for (char in body) {
                when {
                    escaped -> {
                        if (char != '|') cell.append('\\')
                        cell.append(char)
                        escaped = false
                    }

                    char == '\\' -> escaped = true

                    char == '|' -> {
                        cells += cell.toString().trim(' ', '\t')
                        cell.clear()
                    }

                    else -> cell.append(char)
                }
            }
            if (escaped) cell.append('\\')
            cells += cell.toString().trim(' ', '\t')
            return cells
        }

        private fun aligns(line: String): List<Align>? {
            val cells = cells(line) ?: return null
            return cells.map { cell ->
                val dashes = cell.trim(':')
                if (dashes.isEmpty() || dashes.any { it != '-' }) return null
                val left = cell.startsWith(":")
                val right = cell.endsWith(":")
                when {
                    left && right -> Align.Center
                    right -> Align.Trailing
                    else -> Align.Leading
                }
            }
        }
    }
}
