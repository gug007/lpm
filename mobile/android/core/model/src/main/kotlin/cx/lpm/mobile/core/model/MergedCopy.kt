package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A copy whose pull request has merged with every commit it holds. [clean]: no
 * uncommitted or untracked files and no stash, so removing it loses nothing.
 */
data class MergedCopy(
    val project: String,
    val number: Int,
    val clean: Boolean,
    val isGitLab: Boolean = false
) {
    companion object {
        fun parse(o: JsonObject): MergedCopy? {
            val project = o.string("project")?.takeIf { it.isNotEmpty() } ?: return null
            return MergedCopy(
                project = project,
                number = o.int("number") ?: 0,
                clean = o.bool("clean") ?: false,
                isGitLab = o.string("host") == "gitlab"
            )
        }
    }
}

/**
 * The copies to offer to remove, by the rules of the desktop sidebar's offer
 * (mergedCopies.ts): clean, not put off for that pull request ([dismissed]), and with
 * no agent at work or waiting on an answer in them.
 */
fun List<Project>.offeredToRemove(
    merged: List<MergedCopy>,
    dismissed: Map<String, Int>
): List<Project> = filter { p ->
    val copy = merged.firstOrNull { it.project == p.name }
    p.isDuplicate && copy != null && copy.clean && dismissed[p.name] != copy.number &&
        p.busyAgents() == 0
}
