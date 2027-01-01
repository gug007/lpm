package cx.lpm.mobile.core.model

/** How a past session's agent last answered (iOS `PastAnswer`). */
sealed interface PastAnswer {
    data class Said(val text: String) : PastAnswer

    data object None : PastAnswer

    /** The Mac can't read this agent's answers. */
    data object Unreadable : PastAnswer

    data object TimedOut : PastAnswer

    companion object {
        private const val ENOUGH = 240

        /** What [markdown] says, for a few lines of a menu. */
        fun of(markdown: String?): PastAnswer {
            val words = plainWords(markdown.orEmpty())
            return if (words.isEmpty()) None else Said(words.take(ENOUGH))
        }
    }
}
