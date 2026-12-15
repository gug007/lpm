package cx.lpm.mobile.core.model

/**
 * What an agent tab left for you: the answer a finished turn ended on (iOS
 * `AgentReply`). Unread until it's marked read, here, in its session or on the Mac, which
 * is the projects list's own seen state.
 */
data class AgentReply(
    val project: String,
    val row: ProjectAgentRow,
    /** The answer the turn ended on, as Markdown; null while the phone has none. */
    val text: String?,
    /** The project as the projects list names it: a copy by its own label. */
    val projectLabel: String = ""
) {
    val projectTitle: String get() = projectLabel.ifEmpty { project }

    /**
     * One line of it for the list: its closing paragraph, which most
     * often is what the agent asks next, as the Mac's notification says it.
     */
    val preview: String by lazy { text?.let(::closingParagraph) ?: fallback(row.state) }

    val id: String get() = project + "\u0000" + terminal
    val terminal: String get() = row.terminalId ?: row.id
    val unread: Boolean get() = !row.seen

    /** Millis: when it finished. */
    val at: Long get() = row.until ?: row.since ?: 0

    companion object {
        /**
         * The last paragraph of prose as one line, its Markdown emphasis and links dropped:
         * what the desktop's push_detail.rs sends as a finish's summary.
         */
        fun closingParagraph(text: String): String? {
            val prose = lastProse(text.takeLast(4_000)) ?: return null
            val line = prose.split(Whitespace).filter { it.isNotEmpty() }.joinToString(" ")
                .replace("**", "")
                .replace("`", "")
                .replace(Link, "$1")
                .trim('#', '>', ' ')
            return line.takeIf { it.isNotEmpty() }?.take(300)
        }

        /** Read from the end: a code block is passed over whole, blank lines in it too. */
        private fun lastProse(text: String): String? {
            val paragraph = ArrayDeque<String>()
            var code: String? = null
            for (raw in text.lines().asReversed()) {
                val line = raw.trim()
                val fence = MarkdownFence.marks(line)
                val prose = fence == null && code == null && line.isNotEmpty()
                if (prose && !line.startsWith("|")) {
                    paragraph.addFirst(line)
                    continue
                }
                if (paragraph.isNotEmpty()) break
                code = if (code == null) fence else code.takeIf { it != fence }
            }
            return paragraph.takeIf { it.isNotEmpty() }?.joinToString(" ")
        }

        private fun fallback(state: AgentState): String =
            if (state == AgentState.Error) "Stopped with a problem" else "Finished"

        private val Whitespace = Regex("\\s+")
        private val Link = Regex("""!?\[([^\]]*)]\([^)]*\)""")
    }
}
