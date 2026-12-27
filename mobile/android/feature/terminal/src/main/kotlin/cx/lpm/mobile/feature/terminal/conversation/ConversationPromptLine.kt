package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow

/**
 * What the line across the top of the chat says: the prompt of the turn being read, and
 * the prompts the steps lead to, [before] and [after], null when there's nowhere to go.
 * [several]: there are prompts to step between. iOS `ConversationPromptLine`, the
 * desktop's src/conversation/pinnedPrompt.ts.
 */
internal data class ConversationPromptLine(
    val prompt: Prompt,
    val before: String? = null,
    val after: String? = null,
    val several: Boolean = false
) {
    /** A prompt: its row, its words and when it was sent. */
    data class Prompt(val row: String, val text: String, val at: Long?)

    companion object {
        /** Every prompt in the chat, in its order. */
        fun all(rows: List<ConversationRow>): List<Prompt> = rows.mapNotNull(::prompt)

        /** Those of [prompts] holding every word of [query], in their order. */
        fun having(query: String, prompts: List<Prompt>): List<Prompt> {
            val words = query.lowercase().split(spaces).filter { it.isNotEmpty() }
            if (words.isEmpty()) return prompts
            return prompts.filter { prompt ->
                val text = prompt.text.lowercase()
                words.all { it in text }
            }
        }

        /**
         * For the turn the row [top] at the top of the screen is in. It stays while that
         * turn's prompt shows, so stepping from one to the next never takes the buttons
         * from under the finger. Only at the chat's start, with the first prompt still the
         * top row, is there none, unless [always]. Previous goes to the turn's own prompt
         * first, then to the one before; [passed] when that prompt is the top row and
         * starts above it. Next at the chat's start leads past a first prompt with only its
         * day over it.
         */
        fun of(
            rows: List<ConversationRow>,
            top: String?,
            always: Boolean = false,
            passed: Boolean = false
        ): ConversationPromptLine? {
            val prompts = rows.mapIndexedNotNull { index, row -> prompt(row)?.let { index to it } }
            val first = prompts.firstOrNull()?.second ?: return null
            val several = prompts.size > 1
            val at = top?.let { id -> rows.indexOfFirst { it.id == id } } ?: -1
            val found = prompts.indexOfLast { (index, _) -> index <= at }
            if (found < 0) {
                if (!always) return null
                val starts = rows.subList(0, prompts[0].first).all { it is ConversationRow.Day }
                val next = if (starts) prompts.getOrNull(1)?.second else first
                return ConversationPromptLine(first, after = next?.row, several = several)
            }
            val shows = prompts[found].first == at
            if (!always && found == 0 && shows) return null
            return ConversationPromptLine(
                prompts[found].second,
                before = prompts.getOrNull(if (shows && !passed) found - 1 else found)?.second?.row,
                after = prompts.getOrNull(found + 1)?.second?.row,
                several = several
            )
        }

        private val spaces = Regex("\\s+")

        private fun prompt(row: ConversationRow): Prompt? {
            val item = (row as? ConversationRow.Entry)?.item ?: return null
            val prompt = item.kind as? ConversationItem.Kind.Prompt ?: return null
            return Prompt(row.id, prompt.text, item.at)
        }
    }
}
