package cx.lpm.mobile.core.model

/**
 * What in a command deserves a second look before it runs (the desktop's `findRisk` in
 * commandDetect.ts, whose test keeps the two lists the same).
 */
data class CommandRisk(
    val reason: String,
    /** The part of the command that does it. */
    val range: IntRange
) {
    companion object {
        private val risks = listOf(
            "Deletes files" to
                """(?:^|[;&|(\n]\s*|\b(?:sudo|xargs)\s+)rm\s""",
            "Discards changes" to
                """\bgit\s+(?:clean\s+-\w*f|reset\s+--hard|checkout\s+(?:--\s+)?\.(?:\s|${'$'})|restore\s+\.(?:\s|${'$'}))""",
            "Rewrites history on the remote" to
                """\bgit\s+push\b.*\s(?:--force(?:-with-lease)?|-f)\b""",
            "Deletes a branch" to
                """\bgit\s+branch\s+-D\b""",
            "Runs a downloaded script" to
                """\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b""",
            "Runs as administrator" to
                """\bsudo\b""",
            "Erases a disk" to
                """\b(?:dd|mkfs(?:\.\w+)?|shred)\s|\bdiskutil\s+erase""",
            "Changes permissions" to
                """\bchmod\s+(?:-R\s+)?777\b|\bchown\s+-R\b""",
            "Stops processes" to
                """\b(?:kill(?:all)?\s+-9|pkill)\b""",
            "Deletes data" to
                """(?i)\b(?:drop|truncate)\s+(?:table|database)\b""",
            "Deletes resources" to
                """\b(?:docker\s+(?:system\s+prune|volume\s+rm|rm\s+-f)|kubectl\s+delete|terraform\s+destroy)\b""",
            "Publishes a package" to
                """\b(?:npm|pnpm|yarn|cargo|gem)\s+publish\b"""
        ).map { (reason, test) -> reason to Regex(test) }

        fun of(command: String): CommandRisk? = risks.firstNotNullOfOrNull { (reason, test) ->
            test.find(command)?.let { hit ->
                val lead = hit.value.takeWhile { it.isWhitespace() || it in ";&|(" }.length
                val start = hit.range.first + lead
                val length = hit.value.drop(lead).trimEnd().length
                CommandRisk(reason, start until start + length)
            }
        }
    }
}
