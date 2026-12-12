package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontFamily
import cx.lpm.mobile.core.designsystem.component.MarkdownBlock.Kind

/**
 * The next steps a reply ends on, which offer to be asked for: the list that's its last
 * block, or the one before a closing question, under words that offer them. A list with
 * lists in its items is the reply's own matter. iOS `MarkdownFollowUps`, the desktop's
 * remarkFollowUps.ts.
 */
object MarkdownFollowUps {
    /** Words that say a list is what to do next, rather than what was done. */
    private val LEAD_IN = Regex(
        """\b(next steps?|next up|follow[- ]?ups?|suggest\w*|recommend\w*|could also|""" +
            """you (?:might|may|could)|want me to|would you like|shall I|should I|options?|""" +
            """ideas?|consider|from here|if you(?:'d| would)? like)\b""",
        RegexOption.IGNORE_CASE
    )

    /**
     * A closing question that offers the list above it points back at it; one that asks
     * about something else leaves a list of what was done as it is.
     */
    private val POINTS_BACK = Regex(
        """\b(these|those|them|either|any|which|both|all of|one of|the above)\b""",
        RegexOption.IGNORE_CASE
    )
    private val WHITESPACE = Regex("""\s+""")
    private val CODE = SpanStyle(fontFamily = FontFamily.Monospace)
    private val PLAIN = SpanStyle()
    private const val MAX_ITEMS = 8
    private const val MAX_CHARS = 300

    /** Each next step's words, by its list item's block id. */
    fun items(blocks: List<MarkdownBlock>): Map<Int, String> {
        val last = blocks.lastOrNull() ?: return emptyMap()
        val asks = last.kind == Kind.Paragraph && plain(last.text).endsWith("?")
        val end = if (asks) blocks.size - 1 else blocks.size
        var start = end
        while (start > 0 && blocks[start - 1].kind is Kind.ListItem) start--
        val list = blocks.subList(start, end)
        if (list.isEmpty() || list.size > MAX_ITEMS ||
            list.any { (it.kind as Kind.ListItem).depth != 0 }
        ) {
            return emptyMap()
        }
        val lead = blocks.getOrNull(start - 1)
        val leads = lead != null &&
            (lead.kind == Kind.Paragraph || lead.kind is Kind.Heading) &&
            offers(plain(lead.text))
        val question = plain(last.text)
        val offered = asks && offers(question) && POINTS_BACK.containsMatchIn(question)
        if (!leads && !offered) return emptyMap()
        return list.mapNotNull { item ->
            plain(item.text).takeIf { it.isNotEmpty() && it.length <= MAX_CHARS }
                ?.let { item.id to it }
        }.toMap()
    }

    private fun offers(text: String): Boolean = LEAD_IN.containsMatchIn(text)

    /** An item's words on one line, its code spans still in backticks. */
    fun plain(text: String): String {
        val parsed = markdownInline(text, CODE, PLAIN)
        val words = buildString {
            var at = 0
            parsed.spanStyles.filter { it.item == CODE }.sortedBy { it.start }.forEach { span ->
                append(parsed.text, at, span.start)
                append('`').append(parsed.text, span.start, span.end).append('`')
                at = span.end
            }
            append(parsed.text, at, parsed.length)
        }
        return words.replace(WHITESPACE, " ").trim()
    }
}
