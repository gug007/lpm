package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/** Words a written answer often is, offered beside the words field so a tap answers. */
object WatchSuggestions {
    /** A finished turn's Reply. */
    val reply = listOf("Continue", "Looks good, commit it", "Run the tests", "Explain the change")

    /** A permission prompt's "Tell Claude…": what to do instead. */
    val instead = listOf("Ask me first", "Try another way", "Stop here")
}

/** One of the words a written answer offers in a tap; [recent] when said on this watch. */
data class WatchChip(val words: String, val recent: Boolean)

/**
 * Your own recent answers first, then the button's suggestions not among them. A button
 * with no suggestions takes a question's own answer, which no recent one fits.
 */
fun chips(button: WatchButton, recents: List<String>): List<WatchChip> {
    val recent = if (button.suggestions.isEmpty()) emptyList() else recents
    return recent.map { WatchChip(it, recent = true) } +
        button.suggestions.filterNot { it in recent }.map { WatchChip(it, recent = false) }
}

/** A Talk sentence said on this watch, with the symbol of what it did. */
@Serializable
data class TalkRecent(val text: String, val icon: String)

/**
 * What was said on this watch lately, offered first next time (iOS `WatchRecents`):
 * replies to a finished turn, what a prompt was told instead, and Talk's sentences.
 */
object WatchRecents {
    const val KEEP = 3
    const val TALK_KEY = "recentTalk"

    /** Where a kind's answers are kept; an answer to a question fits only that question. */
    fun key(kind: WatchKind): String? = when (kind) {
        WatchKind.Finished -> "recentReplies"
        WatchKind.Permission -> "recentInstead"
        WatchKind.Question -> null
    }

    /** `said` first, then the rest without it, as many as are kept. */
    fun <T> noted(said: T, kept: List<T>, same: (T, T) -> Boolean = { a, b -> a == b }): List<T> =
        (listOf(said) + kept.filterNot { same(it, said) }).take(KEEP)
}
