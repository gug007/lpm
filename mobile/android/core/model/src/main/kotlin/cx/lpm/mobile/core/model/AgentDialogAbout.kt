package cx.lpm.mobile.core.model

/** What a question is about: the command or the change itself, and what the agent says over it. */
data class AgentDialogAbout(val why: List<String>, val what: List<String>)

private val shellTitle = Regex("(?:Bash|PowerShell) command")

/**
 * What the question is about, whole. Claude Code titles a command and describes it on
 * the next line; Codex marks it with "$" (the desktop's agentDialogAbout.ts).
 */
val AgentDialog.about: AgentDialogAbout
    get() {
        val lines = details + more
        val marked = lines.indexOfFirst { it.startsWith("$ ") }
        val at = when {
            marked >= 0 -> marked
            lines.firstOrNull()?.matches(shellTitle) == true -> minOf(2, lines.size - 1)
            else -> 0
        }
        return AgentDialogAbout(lines.take(at), lines.drop(at))
    }
