package cx.lpm.mobile.core.model

/**
 * The lines about a question, for a place with room for only a few (iOS
 * `AgentAskDetails`): [about] may be cut short there, [kept] never is. It says how many
 * lines the Mac left out ("… 3 more lines") and what Allow picks when that isn't a plain
 * "Yes".
 */
data class AgentAskDetails(val about: List<String>, val kept: List<String>) {
    /** [about] joined with [separator], short enough for [kept] to show too when there is any. */
    fun aboutText(separator: String, room: Int): String {
        val text = about.joinToString(separator)
        return if (kept.isEmpty() || text.length <= room) text else text.take(room).trimEnd() + "…"
    }

    /** What to show with [about] said in its place: that, then every line of [kept]. */
    fun withKept(about: String): List<String> = (listOf(about) + kept).filter { it.isNotEmpty() }

    companion object {
        fun of(lines: List<String>): AgentAskDetails {
            val at = lines.indexOfFirst(::isKept).takeIf { it >= 0 } ?: lines.size
            return AgentAskDetails(lines.take(at), lines.drop(at))
        }

        /** The Mac's own line for [count] lines it left out; null for none. */
        fun leftOut(count: Int): String? = when {
            count <= 0 -> null
            count == 1 -> "… 1 more line"
            else -> "… $count more lines"
        }

        private fun isKept(line: String) =
            LEFT_OUT.matches(line) || line.startsWith("Allow picks “")

        private val LEFT_OUT = Regex("""… \d+ more lines?""")
    }
}
