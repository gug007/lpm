package cx.lpm.mobile.core.model

/**
 * What an agent tab left for you: the answer a finished turn ended on (iOS
 * `AgentReply`). Unread until its agent is seen, by opening its tab or marking it read,
 * which is the projects list's own seen state.
 */
data class AgentReply(
    val project: String,
    val row: ProjectAgentRow,
    /** The answer the turn ended on, as Markdown; null while the phone has none. */
    val text: String?
) {
    /**
     * One line of it for the strip and the list: its closing paragraph, which most
     * often is what the agent asks next, as the Mac's notification says it.
     */
    val preview: String = text?.let(::closingParagraph) ?: fallback(row.state)

    val id: String get() = project + "\u0000" + terminal
    val terminal: String get() = row.terminalId ?: row.id
    val unread: Boolean get() = !row.seen

    /** Millis: when it finished. */
    val at: Long get() = row.until ?: row.since ?: 0

    /**
     * Marking read is the agent's seen state, which only a Mac that keeps finished
     * agents listed holds ([keepsFinished]); another would archive it.
     */
    fun canMarkRead(archives: Boolean, keepsFinished: Boolean): Boolean =
        archives && keepsFinished && unread && row.state.isFinished

    fun canMarkUnread(archives: Boolean): Boolean = archives && !unread && row.state.isFinished

    companion object {
        /** "now", "6m", "3h", "2d": how long ago, for a row with little room. */
        fun age(millis: Long): String {
            val minutes = maxOf(0, millis) / 60_000
            return when {
                minutes < 1 -> "now"
                minutes < 60 -> "${minutes}m"
                minutes < 24 * 60 -> "${minutes / 60}h"
                else -> "${minutes / (24 * 60)}d"
            }
        }

        /** "6m ago", or "just now". */
        fun ago(millis: Long): String = age(millis).let {
            if (it ==
                "now"
            ) {
                "just now"
            } else {
                "$it ago"
            }
        }

        /**
         * The last paragraph of prose as one line, its Markdown emphasis dropped: what
         * the desktop's push_detail.rs sends as a finish's summary.
         */
        fun closingParagraph(text: String): String? {
            val paragraph = text.takeLast(4_000)
                .replace("\r\n", "\n")
                .split("\n\n")
                .map { it.trim() }
                .lastOrNull { it.isNotEmpty() && !it.startsWith("```") && !it.startsWith("|") }
                ?: return null
            val line = paragraph.split(Whitespace).filter { it.isNotEmpty() }.joinToString(" ")
                .replace("**", "")
                .replace("`", "")
                .trim('#', '>', ' ')
            return line.takeIf { it.isNotEmpty() }?.take(300)
        }

        private fun fallback(state: AgentState): String =
            if (state == AgentState.Error) "Stopped with a problem" else "Finished"

        private val Whitespace = Regex("\\s+")
    }
}
