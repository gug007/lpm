package cx.lpm.mobile.core.model

/** What a question is about: the command or the change itself, and what the agent says over it. */
data class AgentDialogAbout(val why: List<String>, val what: List<String>)

internal val shellTitle = Regex("(?:Bash|PowerShell) command")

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
        return AgentDialogAbout(lines.take(at).filterNot(shellTitle::matches), lines.drop(at))
    }

private val reason = Regex("^Reason:\\s+")
private val runsHere = Regex("Environment:\\s+local")

/**
 * What the agent says a command it wants to run is for, under where it would run when that
 * isn't on the Mac itself; null when it says neither.
 */
val AgentDialog.commandPurpose: String?
    get() {
        val why = about.why
        val titled = details.firstOrNull()?.matches(shellTitle) == true
        val from = why.indexOfFirst(reason::containsMatchIn).takeIf { it >= 0 }
            ?: if (titled) 0 else why.size
        val purpose = why.drop(from).joinToString(" ").replaceFirst(reason, "")
        return (why.take(from).filterNot(runsHere::matches) + purpose)
            .filter(String::isNotEmpty)
            .joinToString("\n")
            .ifEmpty { null }
    }
