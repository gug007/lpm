package cx.lpm.mobile.feature.terminal.composer

/**
 * The agents whose prompt runs a message that starts with "!" as a shell command, and
 * say so while it's typed: Claude Code ("shell mode"), Codex ("Shell mode"), Gemini CLI
 * and OpenCode ("Shell"). The desktop's composerShell.ts.
 */
internal object ComposerShell {
    private val agents = setOf("claude", "codex", "gemini", "opencode")

    /** Whether [agent], at its prompt, runs [text] sent as it stands as a shell command. */
    fun runsAsShell(agent: String, text: CharSequence): Boolean =
        agent in agents && text.startsWith("!")
}
