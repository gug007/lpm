package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle

/** What's searched for in a step's output, and which match is the one shown. */
@Immutable
internal data class ConversationFind(val query: String = "", val current: Match? = null) {
    /** Match [nth] within [unit]: a line, or a diff's block. */
    data class Match(val unit: Int, val nth: Int)

    /** Every match of [query] in each unit's text, in order. */
    fun matches(units: List<Pair<Int, String>>): List<Match> {
        if (query.isEmpty()) return emptyList()
        return units.flatMap { (unit, text) -> ranges(text).indices.map { Match(unit, it) } }
    }

    /** Where [text] matches, the current match stronger, in [yellow]. */
    fun marks(text: String, unit: Int, yellow: Color): List<AnnotatedString.Range<SpanStyle>> =
        ranges(text).mapIndexed { nth, range ->
            val strong = current == Match(unit, nth)
            val style = SpanStyle(
                background = yellow.copy(alpha = if (strong) 0.9f else 0.4f),
                color = if (strong) Color.Black else Color.Unspecified
            )
            AnnotatedString.Range(style, range.first, range.last + 1)
        }

    private fun ranges(text: String): List<IntRange> {
        if (query.isEmpty()) return emptyList()
        val found = mutableListOf<IntRange>()
        var from = 0
        while (true) {
            val at = text.indexOf(query, from, ignoreCase = true)
            if (at < 0) break
            found += at until at + query.length
            from = at + query.length
        }
        return found
    }
}
