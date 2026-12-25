package cx.lpm.mobile.core.data.git

/**
 * A failed Git operation as the alert shows it: "Pull failed" over what Git said. One
 * whose commit is in without its push offers a way on that only pushes ([repush]).
 */
data class GitOpError(val title: String, val message: String, val repush: Repush? = null) {
    /**
     * Push again, or take in the commits origin has first, as pushing again would only be
     * refused again.
     */
    enum class Repush(val label: String) {
        Retry("Retry"),
        PullFirst("Pull and push")
    }

    companion object {
        // The Mac ends the message for a push origin refused because it has commits we
        // don't with this phrase (gitpush.rs).
        private const val PULL_FIRST_HINT = "Pull first, then push"
        private val WARNING = Regex("^warning:", RegexOption.IGNORE_CASE)
        private val SPEAKER =
            Regex("""^(?:(?:ssh|remote|fatal|error):\s+)+""", RegexOption.IGNORE_CASE)
        private val ACCESS = Regex("""^unable to access '[^']*':\s+""")
        private val HOSTNAME = Regex("""^(Could not resolve hostname [^\s:]+):.*$""")

        /**
         * The commit is in and its push failed: why on the first line, then the rest of
         * what Git said.
         */
        fun unpushed(error: String): GitOpError {
            val text = error.trim()
            val lines = text.split("\n")
            val at = lines.indexOfFirst {
                it.isNotBlank() && !WARNING.containsMatchIn(it.trim())
            }
            val rest = lines.filterIndexed { i, _ -> i != at }.joinToString("\n").trim()
            return GitOpError(
                title = "Committed, but not pushed",
                message = listOf(reason(lines.getOrElse(at) { "" }), rest)
                    .filter { it.isNotEmpty() }.joinToString("\n\n"),
                repush = if (PULL_FIRST_HINT in text) Repush.PullFirst else Repush.Retry
            )
        }

        /**
         * Why a push failed, on one line of git's output: "Could not resolve hostname
         * github.com" (the desktop's `pushErrorReason`).
         */
        private fun reason(line: String): String = line.trim()
            .replace(SPEAKER, "")
            .replace(ACCESS, "")
            .replace(HOSTNAME, "$1")
    }
}
