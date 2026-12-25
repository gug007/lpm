package cx.lpm.mobile.feature.memory.search

import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.MemorySession
import cx.lpm.mobile.feature.memory.format.memorySubtitle

/** Below this the whole list is on screen at once, so a search field saves nothing. */
internal const val MEMORY_SEARCH_FROM = 4

// How much of a line fits in a row, and how far into it a word is still in sight.
private const val ROW_CHARS = 100
private const val BEFORE = 48

private val WHITESPACE = Regex("\\s+")
private val MARKS = Regex("^\\s*(?:[#>*+-]+|\\d+\\.)\\s+|\\*\\*|`")

/**
 * A session of the Memory list, with the line a search found it by when neither its
 * title nor its goal shows the words.
 */
data class MemorySearchRow(val session: MemorySession, val found: String)

internal fun memoryWords(query: String): List<String> =
    query.lowercase().split(WHITESPACE).filter { it.isNotEmpty() }

/**
 * The sessions [query] finds, in the list's order (iOS `MemorySearch.rows`): those the
 * Mac found in their whole text ([hits], once it answered) and those whose title, id or
 * preview, all the phone holds, says every word.
 */
internal fun List<MemorySession>.searched(
    query: String,
    hits: List<MemorySearchHit>?
): List<MemorySearchRow> {
    val words = memoryWords(query)
    if (words.isEmpty()) return map { MemorySearchRow(it, "") }
    val lines = hits.orEmpty().associate { it.name to it.line }
    return mapNotNull { session ->
        val line = lines[session.name]
        if (line == null && !session.says(words)) return@mapNotNull null
        val shown = session.title + "\n" + memorySubtitle(session).take(ROW_CHARS)
        MemorySearchRow(session, session.lineFor(line.orEmpty(), shown.lowercase(), words))
    }
}

private fun MemorySession.says(words: List<String>): Boolean {
    val all = "$title\n$name\n$content".lowercase()
    return words.all { it in all }
}

/** The line that says the words the row doesn't show, or the id that does. */
private fun MemorySession.lineFor(line: String, shown: String, words: List<String>): String {
    val missing = words.filter { it !in shown }
    if (missing.isEmpty()) return ""
    var best = ""
    var most = 0
    for (candidate in listOf(line) + content.split("\n")) {
        val low = candidate.lowercase()
        val held = missing.count { it in low }
        if (held > most) {
            best = candidate
            most = held
        }
    }
    if (most == 0) return if (missing.any { it in name }) name else ""
    return clip(best.replace(MARKS, "").trim(), missing)
}

/** A long line from near its first word on, so the row shows the word. */
private fun clip(line: String, words: List<String>): String {
    val at = words.map { line.indexOf(it, ignoreCase = true) }.filter { it >= 0 }.minOrNull() ?: 0
    if (at <= BEFORE) return line
    val near = at - BEFORE / 2
    val space = line.lastIndexOf(' ', near - 1)
    return "…" + line.substring(if (space >= 0) space + 1 else near)
}
