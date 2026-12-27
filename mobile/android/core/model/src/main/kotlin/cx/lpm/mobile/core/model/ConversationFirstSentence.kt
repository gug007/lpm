package cx.lpm.mobile.core.model

private val closedFence = Regex("```[\\s\\S]*?```")
private val openFence = Regex("```[\\s\\S]*?(?:```|$)")
private val codeSpan = Regex("`([^`]*)`")
private val link = Regex("!?\\[([^\\]]*)\\]\\([^)]*\\)")
private val lineMark =
    Regex("^\\s{0,3}(#{1,6}\\s+|>\\s?|[-*+]\\s+|\\d+\\.\\s+)", RegexOption.MULTILINE)
private val bold = Regex("\\*\\*([^*]+)\\*\\*")
private val strong = Regex("__([^_]+)__")
private val italic = Regex("\\*([^*\\n]+)\\*")
private val spaces = Regex("\\s+")

private val noWords = Regex("^\\s*(?:#{1,6}\\s|\\||[-=*_]{3,}\\s*$|<)")
private val listItem = Regex("^\\s*(?:[-*+]|\\d+[.)])\\s")
private val sentenceEnd = Regex("[.!?](?=\\s+[^\\s\\p{Ll}])")
private val lastStop = Regex("([^.])\\.$")

/** Markdown as the words it reads as, on one line (the desktop's conversation/plainText.ts). */
internal fun plainWords(markdown: String): String = markdown
    .replace(closedFence, " ")
    .replace(codeSpan, "$1")
    .replace(link, "$1")
    .replace(lineMark, "")
    .replace(bold, "$1")
    .replace(strong, "$1")
    .replace(italic, "$1")
    .replace(spaces, " ")
    .trim()

/**
 * The first thing a report says, on one line: past its headings and any line that only
 * leads up to what comes next, up to its first full stop. "" for a report of code alone.
 */
fun firstSentence(markdown: String): String {
    val lines = markdown.replace(openFence, "\n\n").split('\n')
        .map { if (noWords.containsMatchIn(it)) "" else it }
    var lead = ""
    var i = 0
    while (i < lines.size) {
        var said = lines[i++]
        if (plainWords(said).isEmpty()) continue
        // A paragraph goes on over the lines it was broken at; a list item is its own.
        while (i < lines.size && lines[i].isNotBlank() && !listItem.containsMatchIn(lines[i])) {
            said += " ${lines[i++]}"
        }
        val words = plainWords(said)
        val end = sentenceEnd.find(words)
        val sentence = if (end == null) words else words.take(end.range.first + 1)
        if (!sentence.endsWith(":")) return sentence.replace(lastStop, "$1")
        if (lead.isEmpty()) lead = sentence
    }
    return lead
}
