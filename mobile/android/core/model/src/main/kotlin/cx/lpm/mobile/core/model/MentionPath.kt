package cx.lpm.mobile.core.model

/** What Gemini CLI's own file picker escapes with a backslash. */
private val GEMINI_ESCAPED = Regex("""[ \t()\[\]{};|*?`'"#&<>!~$\\]""")

/**
 * A path after "@" as the agent reads one with a space in it (the desktop's
 * `mentionPath`): Claude Code takes `@my file.txt` as a file named "my" and attaches
 * nothing, so the path goes in quotes; Gemini CLI wants each space escaped.
 */
fun mentionPath(path: String, agent: String, windows: Boolean = false): String = when {
    path.none(Char::isWhitespace) -> path
    agent == "gemini" && !windows -> path.replace(GEMINI_ESCAPED) { "\\${it.value}" }
    '"' in path -> path
    else -> "\"$path\""
}
