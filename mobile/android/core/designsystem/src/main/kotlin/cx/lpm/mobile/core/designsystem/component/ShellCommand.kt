package cx.lpm.mobile.core.designsystem.component

/**
 * What a shell block in markdown gives a new terminal to run (iOS `ShellCommand`), as
 * the desktop's code blocks read it.
 */
object ShellCommand {
    private val languages = setOf(
        "sh",
        "bash",
        "zsh",
        "shell",
        "console",
        "shell-session",
        "shellsession",
        "terminal"
    )

    fun isShell(language: String): Boolean = language.lowercase() in languages

    /**
     * What Run in Terminal types for a block, or nothing where it isn't offered: a shell
     * block, or one of plain text that reads as commands and isn't a file's.
     */
    internal fun offered(code: String, language: String, file: CodeFile?): String {
        val runs = isShell(language) ||
            (file == null && MarkdownBlock.isPlainText(language) && PlainCommands.reads(code))
        return if (runs) commands(code) else ""
    }

    /**
     * The commands a block holds. A session shown with "$ " prompts gives the lines
     * after them, and the lines that continue one, but not their output.
     */
    fun commands(code: String): String {
        val lines = code.split("\n")
        if (lines.none { prompted(it) != null }) return code.trim()
        val kept = mutableListOf<String>()
        var continued = false
        for (line in lines) {
            val command = prompted(line)
            if (command == null && !continued) continue
            val next = command ?: line
            kept += next
            continued = next.trimEnd().endsWith("\\")
        }
        return kept.joinToString("\n").trim()
    }

    private fun prompted(line: String): String? {
        val start = line.trimStart(' ', '\t')
        return if (start.startsWith("$ ")) start.removePrefix("$ ") else null
    }
}
