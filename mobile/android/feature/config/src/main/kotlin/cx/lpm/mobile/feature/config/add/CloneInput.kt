package cx.lpm.mobile.feature.config.add

import cx.lpm.mobile.core.model.trimmingWhitespace

/** What to clone; [branch] is from a command's -b / --branch, or "". */
data class CloneInput(val url: String, val branch: String) {
    /** Whether the Mac can clone it, by its own rule (projects_crud validate_clone_url). */
    val isRepository: Boolean
        get() = !REFUSED.containsMatchIn(url) && CLONE_URL.containsMatchIn(url)
}

private val REFUSED = Regex("""[`$;&|<>()\\"'\s]""")
private val CLONE_URL = Regex("""^(?:(?:https?|ssh|git)://[^\s/]|[^\s@]*@[^\s:]+:\S)""")
private val OWNER_REPO =
    Regex("""^[a-z0-9][a-z0-9-]{0,38}/(?!\.{1,2}$)[\w.-]+$""", RegexOption.IGNORE_CASE)

private val COMMAND = Regex("""^(?:\$\s+)?git\s+clone\s+""", RegexOption.IGNORE_CASE)
private val REMOTE =
    Regex("""^(?:[a-z][a-z0-9+.-]*://|[^\s@/]+@[^\s:/]+:)""", RegexOption.IGNORE_CASE)

/** github.com/acme/storefront: a host with a dot, then a path. */
private val PLAIN_ADDRESS =
    Regex("""^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?/[^\s/]""", RegexOption.IGNORE_CASE)
private val QUOTED = Regex("""^(["'])(.*)\1$""")
private val LINE_END = Regex("""[\r\n;&|]""")
private val SPACES = Regex("""\s+""")

/**
 * What to clone, from what people have at hand: an address with or without https://,
 * owner/repo on GitHub, or the whole `git clone …` line a README gives. Text that is none
 * of them comes back as it was, trimmed. Mirrors the desktop's `typedClone`.
 */
fun cloneInput(text: String): CloneInput {
    val raw = text.trimmingWhitespace()
    val command = COMMAND.find(raw) ?: return CloneInput(onGitHub(withScheme(unquoted(raw))), "")
    val line = raw.substring(command.range.last + 1).split(LINE_END, limit = 2).first()
    val words = line.trim().split(SPACES).map(::unquoted)
    val address =
        words.firstOrNull { REMOTE.containsMatchIn(it) || PLAIN_ADDRESS.containsMatchIn(it) }
            ?: return CloneInput(raw, "")
    return CloneInput(withScheme(address), branchOf(words))
}

private fun unquoted(word: String): String = QUOTED.find(word)?.groupValues?.get(2) ?: word

private fun withScheme(address: String): String =
    if (PLAIN_ADDRESS.containsMatchIn(address)) "https://$address" else address

private fun onGitHub(address: String): String =
    if (OWNER_REPO.containsMatchIn(address)) "https://github.com/$address" else address

private fun branchOf(words: List<String>): String {
    words.forEachIndexed { i, word ->
        if (word == "-b" || word == "--branch") return words.getOrElse(i + 1) { "" }
        if (word.startsWith(BRANCH_OPTION) && word != BRANCH_OPTION) {
            return word.removePrefix(BRANCH_OPTION)
        }
    }
    return ""
}

private const val BRANCH_OPTION = "--branch="
