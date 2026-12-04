package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.model.ConversationItem

/** The reply the lines quoted in a prompt came from: its entry, when, and the agent's name. */
internal data class ConversationQuoteSource(val id: String, val at: Long?, val agent: String) {
    companion object {
        /** Enough of a quote to find it by. */
        private const val QUOTE_CHARS = 120

        /** The newest reply before entry [prompt] holding [quote], read as [words]. */
        fun find(
            quote: String,
            prompt: String,
            items: List<ConversationItem>,
            agent: String,
            words: ConversationQuoteWords = ConversationQuoteWords()
        ): ConversationQuoteSource? {
            val want = words.of(quote).take(QUOTE_CHARS)
            if (want.isEmpty()) return null
            val end = items.indexOfFirst { it.id == prompt }.takeIf { it >= 0 } ?: items.size
            return items.subList(0, end).asReversed().firstNotNullOfOrNull { item ->
                val text = (item.kind as? ConversationItem.Kind.Text)?.text
                if (text != null && want in words.of(text)) {
                    ConversationQuoteSource(item.id, item.at, agent)
                } else {
                    null
                }
            }
        }
    }
}

/**
 * Text read as lowercase words, each text once: every frame from the Mac looks for the
 * quotes on screen again, and reading the replies' markdown is what that costs.
 */
internal class ConversationQuoteWords {
    private val read = HashMap<String, String>()

    fun of(text: String): String = read.getOrPut(text) {
        markdownPlainText(text)
            .split(SPACES)
            .filter { it.isNotEmpty() }
            .joinToString(" ")
            .lowercase()
    }

    private companion object {
        val SPACES = Regex("""\s+""")
    }
}
