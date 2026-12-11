package cx.lpm.mobile.core.designsystem.component

/** A web or mail address written out in a text: where it ends, and where it goes. */
internal class BareLink(val end: Int, val url: String)

/**
 * The addresses written out in [text], by where each starts, as GitHub's Markdown and
 * iOS's `AttributedString(markdown:)` find them: the marks that close a sentence or a
 * bracket around one aren't its own.
 */
internal fun bareLinks(text: String): Map<Int, BareLink> {
    if ("://" !in text && "www." !in text && '@' !in text) return emptyMap()
    return ADDRESS.findAll(text).mapNotNull { match ->
        val address = trimmed(match.value)
        val url = when {
            address.startsWith("http", ignoreCase = true) -> address
            address.startsWith("www.", ignoreCase = true) -> "http://$address"
            else -> "mailto:$address"
        }
        if (address.length <= match.groupValues[1].length) return@mapNotNull null
        match.range.first to BareLink(match.range.first + address.length, url)
    }.toMap()
}

private fun trimmed(address: String): String {
    var end = address.length
    while (end > 0) {
        val last = address[end - 1]
        val open = OPENING[last]
        val spare = open != null &&
            address.take(end).let { s -> s.count { it == last } > s.count { it == open } }
        if (last !in CLOSING_MARKS && !spare) break
        end--
    }
    return address.take(end)
}

private const val CLOSING_MARKS = "?!.,:;*_~'\""
private val OPENING = mapOf(')' to '(', ']' to '[', '}' to '{')
private val ADDRESS = Regex(
    """(?<![A-Za-z0-9])(?:(https?://|www\.)[^\s<>`]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)""",
    RegexOption.IGNORE_CASE
)
