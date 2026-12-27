package cx.lpm.mobile.core.model

/**
 * The words of a History search, as the Mac takes them: a prompt has to have all of them,
 * in any order, and words in quotes are one phrase.
 */
object HistorySearch {
    fun terms(search: String): List<String> {
        val terms = mutableListOf<String>()
        var rest = search.trimStart()
        while (rest.isNotEmpty()) {
            val term = if (rest[0] in QUOTES) {
                rest = rest.drop(1)
                rest.takeWhile { it !in QUOTES }.also { rest = rest.drop(it.length + 1) }
            } else {
                rest.takeWhile { !it.isWhitespace() }.also { rest = rest.drop(it.length) }
            }
            if (term.isNotBlank()) terms += term.trim()
            rest = rest.trimStart()
        }
        return terms
    }

    /** Whether each word is in one of the [fields]. */
    fun matches(search: String, fields: List<String>): Boolean =
        terms(search).all { term -> fields.any { find(term, it, 0) != null } }

    /** Where [term] comes next, telling capitals apart only outside A–Z, as the Mac does. */
    fun find(term: String, text: String, from: Int): IntRange? {
        if (term.isEmpty()) return null
        return (from..text.length - term.length).firstOrNull { at ->
            term.indices.all { folded(text[at + it]) == folded(term[it]) }
        }?.let { it until it + term.length }
    }

    private fun folded(letter: Char): Char = if (letter in 'A'..'Z') letter + 32 else letter

    private const val QUOTES = "\"“”"
}
