package cx.lpm.mobile.core.model

/** An agent lpm starts, named as the desktop's menus name it. */
data class HandoffAgent(val cli: String, val name: String) {
    companion object {
        val ALL = listOf(
            HandoffAgent("claude", "Claude Code"),
            HandoffAgent("codex", "Codex"),
            HandoffAgent("gemini", "Gemini"),
            HandoffAgent("opencode", "OpenCode")
        )

        /** Where a conversation in [cli] can continue: every other agent, in desktop order. */
        fun othersThan(cli: String): List<HandoffAgent> = ALL.filter { it.cli != cli }
    }
}
