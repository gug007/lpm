package cx.lpm.mobile.core.model

/**
 * The words that find a whole group of the "@" list's rows, as their tag does on the
 * desktop (mentionSearch.ts): "@logs" every service, "@issue" the open issues. Files
 * have none, as "@file" would list them all.
 */
enum class MentionWord(private val word: String) {
    Logs("logs"),
    Agents("agents"),
    Issues("issues"),
    Branches("branches"),
    Notes("notes"),
    Computers("computers");

    fun matches(fragment: String): Boolean =
        fragment.length >= MIN_LETTERS && word.startsWith(fragment, ignoreCase = true)

    private companion object {
        // Fewer letters than this begin too many of the words.
        const val MIN_LETTERS = 2
    }
}

/** Those [named] by the fragment, then the rest when it's the rows' own word. */
fun <T> List<T>.found(fragment: String, word: MentionWord, named: (T) -> Boolean): List<T> {
    val (hits, rest) = partition(named)
    return if (word.matches(fragment)) hits + rest else hits
}
