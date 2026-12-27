package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The pull request made from a branch (`gitBranchPulls`). */
data class GitBranchPull(
    val branch: String,
    override val number: Int,
    val url: String,
    val title: String,
    val state: State,
    /** The branch's other pull requests, newest first. */
    val others: List<Int> = emptyList()
) : ForgeRef {
    enum class State(val label: String) {
        Draft("Draft"),
        Open("Open"),
        Merged("Merged"),
        Closed("Closed")
    }

    override val isGitLab: Boolean get() = "/-/merge_requests/" in url

    /** "Open pull request #42: Two-step checkout flow (also #31)". */
    val spoken: String
        get() {
            val also = others.joinToString(", ") { if (isGitLab) "!$it" else "#$it" }
            return "${state.label} $noun $ref: $title" + if (also.isEmpty()) "" else " (also $also)"
        }

    companion object {
        fun parse(o: JsonObject): GitBranchPull? {
            val branch = o.string("branch") ?: return null
            val number = o.int("number") ?: return null
            return GitBranchPull(
                branch = branch,
                number = number,
                url = o.string("url").orEmpty(),
                title = o.string("title").orEmpty(),
                state = when (o.string("state")) {
                    "MERGED" -> State.Merged
                    "CLOSED" -> State.Closed
                    else -> if (o.bool("isDraft") == true) State.Draft else State.Open
                },
                others = o.ints("others").orEmpty()
            )
        }
    }
}
