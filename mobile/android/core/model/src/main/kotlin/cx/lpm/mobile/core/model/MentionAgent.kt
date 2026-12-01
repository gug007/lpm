package cx.lpm.mobile.core.model

/**
 * Another agent tab in the project, as the composer's @ menu offers it. [insert]
 * replaces the "@fragment" verbatim: the tab's name with its id and how to act once
 * it finishes its turn (`lpm when-done`), worded exactly as the desktop's
 * agentMentions.ts writes it (PROTOCOL.md, "Agent mentions").
 */
data class MentionAgent(val id: String, val name: String, val agent: String, val insert: String) {
    companion object {
        private const val NAME_MAX = 200
        private val PEER_ID = Regex("^peer-[0-9a-f]{8}-(.+)$", RegexOption.DOT_MATCHES_ALL)

        /** A quote in the name would end it early, and its text sits on one line. */
        fun quotable(name: String): String =
            name.replace('"', '\'').trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
                .joinToString(" ").take(NAME_MAX)

        /** The id the agent's lpm knows the tab by: a paired computer's tab carries this Mac's marker. */
        fun hostTabId(id: String): String = PEER_ID.matchEntire(id)?.groupValues?.get(1) ?: id

        fun text(name: String, agent: String, tab: String): String = "\"${quotable(
            name
        )}\" ($agent agent in lpm tab $tab: lpm status shows what it's doing, " +
            "and lpm when-done $tab \"<prompt>\" sends you <prompt> once it finishes its turn)"

        /** What the desktop's menus call an agent CLI. */
        private fun agentName(cli: String): String = when (cli) {
            "claude" -> "Claude Code"
            "codex" -> "Codex"
            "gemini" -> "Gemini"
            "opencode" -> "OpenCode"
            else -> cli
        }

        /** The project's agent tabs other than [own]. */
        fun list(terminals: List<TerminalInfo>, own: String): List<MentionAgent> =
            terminals.filter { it.cli.isNotEmpty() && it.id != own }.map { t ->
                val agent = agentName(t.cli)
                val name = quotable(t.label).ifEmpty { agent }
                MentionAgent(t.id, name, agent, text(name, agent, hostTabId(t.id)))
            }
    }
}
