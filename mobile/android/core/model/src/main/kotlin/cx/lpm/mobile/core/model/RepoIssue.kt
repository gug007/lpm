package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * An open issue of a project's repository (`gitIssues`), as the composer's @ menu and
 * the Issues list offer it. [branch] is what a worktree started from it calls its branch.
 */
data class RepoIssue(
    val number: Int,
    val title: String,
    val labels: List<String>,
    val author: String = "",
    val branch: String = "",
    val url: String = ""
) {
    /** By number, with or without the #, or by part of the title, as the desktop's menu searches. */
    fun matches(fragment: String): Boolean = "#$number $title".contains(fragment, ignoreCase = true)

    /**
     * The Issues list's search: every word, in the number, the title, the labels or who
     * opened it, as the desktop's picker searches.
     */
    fun foundBy(query: String): Boolean {
        val text = "#$number $title ${labels.joinToString(" ")} $author"
        return query.split(Regex("\\s+")).filter { it.isNotEmpty() }
            .all { text.contains(it, ignoreCase = true) }
    }

    companion object {
        fun parse(o: JsonObject): RepoIssue? {
            val number = o.int("number") ?: return null
            return RepoIssue(
                number = number,
                title = o.string("title").orEmpty(),
                labels = o.strings("labels").orEmpty(),
                author = o.string("author").orEmpty(),
                branch = o.string("branch").orEmpty(),
                url = o.string("url").orEmpty()
            )
        }
    }
}

/**
 * One issue, its comments with it (`gitIssue`): as the @ menu puts it in the message,
 * and as an agent started on it is told.
 */
data class RepoIssueText(val mention: String, val prompt: String)

/** The most issues the Mac lists (`gitIssues`). */
const val MAX_LISTED_ISSUES = 100

private const val NEWEST_ISSUES = 5
private const val MATCHING_ISSUES = 20

/** What the @ menu shows: the newest few for an empty fragment, else the matches. */
fun List<RepoIssue>.matching(fragment: String): List<RepoIssue> = if (fragment.isEmpty()) {
    take(NEWEST_ISSUES)
} else {
    found(fragment, MentionWord.Issues) { it.matches(fragment) }.take(MATCHING_ISSUES)
}
