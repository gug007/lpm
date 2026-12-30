package cx.lpm.mobile.core.demo

private val mark = Regex("""^(?:[#>*+-]+|\d+\.)\s+|\*\*|`""")
private val listItem = Regex("""^\s*(?:[*+-]|\d+\.)\s""")
private val sentenceEnd = Regex("""[.!?](?=\s|$)""")

/**
 * Where a session's work stands, as `remote_memory/stage.rs` reads it: the "Next:" line of
 * the newest timeline entry, else the first sentence of Current state (iOS
 * `demoMemoryStage`).
 */
internal fun demoMemoryStage(content: String): Dict? {
    nextStep(content)?.let { return mapOf("next" to true, "text" to it) }
    return firstSentence(section(content, "Current state"))
        ?.let { mapOf("next" to false, "text" to it) }
}

private fun plain(line: String): String = line.trimmingWhitespaces().replace(mark, "")

private fun section(content: String, title: String): List<String> = content.split("\n")
    .dropWhile { !it.startsWith("## $title", ignoreCase = true) }
    .drop(1)
    .takeWhile { !it.startsWith("## ") && !it.startsWith("# ") }

private fun nextStep(content: String): String? {
    val timeline = section(content, "Timeline")
    val newest = timeline.indexOfLast { it.startsWith("### ") }
    if (newest < 0) return null
    val entry = timeline.drop(newest + 1).map(::plain)
    val at = entry.indexOfFirst { it.startsWith("next:", ignoreCase = true) }
    if (at < 0) return null
    val said = entry[at].drop("next:".length).trimmingWhitespaces()
    return said.ifEmpty { entry.getOrNull(at + 1).orEmpty() }.ifEmpty { null }
}

private fun firstSentence(lines: List<String>): String? {
    val shown = lines.dropWhile { it.isBlank() }
    val rest = shown.drop(1).takeWhile { it.isNotBlank() && !listItem.containsMatchIn(it) }
    val text = (shown.take(1) + rest).joinToString(" ", transform = ::plain)
    if (text.isEmpty()) return null
    val end = sentenceEnd.find(text) ?: return text
    return text.substring(0, end.range.last + 1)
}
