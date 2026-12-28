package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What merging a copy into the project it was made from would bring, in the words of the
 * desktop's Git menu (copyMerge.ts).
 */
data class CopyMerge(
    /** The branch the original is on; empty when none is checked out. */
    val into: String,
    /** The copy's commits that branch doesn't have. */
    val commits: Int,
    /** Files that aren't committed, which stay in the copy. */
    val uncommitted: Int,
    /** Git waits on a merge or a rebase in the original. */
    val open: Boolean
) {
    val note: String get() = if (commits > 0) count else "Up to date"

    private val count: String get() = if (commits == 1) "1 commit" else "$commits commits"

    /** What the merge moves, and what it leaves behind. */
    fun question(original: String, item: String): String {
        if (open) {
            return "$original is in the middle of another merge. Finish or abort that one first."
        }
        val place = if (into.isEmpty()) original else "$into, the branch $original is on"
        val moves = "$count from this $item ${if (commits == 1) "goes" else "go"} into $place."
        return listOfNotNull(moves, stays(item)).joinToString("\n\n")
    }

    fun stays(item: String): String? = when {
        uncommitted <= 0 -> null
        uncommitted == 1 -> "1 file with changes that aren't committed stays in the $item only."
        else -> "$uncommitted files with changes that aren't committed stay in the $item only."
    }

    companion object {
        fun parse(o: JsonObject): CopyMerge? = o.int("commits")?.let {
            CopyMerge(
                into = o.string("into").orEmpty(),
                commits = it,
                uncommitted = o.int("uncommitted") ?: 0,
                open = o.bool("open") ?: false
            )
        }
    }
}

/** How a merge into the original ended. */
sealed interface CopyMergeOutcome {
    data class Merged(val stays: String?) : CopyMergeOutcome

    data object Conflicts : CopyMergeOutcome

    data class Failed(val error: String) : CopyMergeOutcome
}

/** Changes with the commits a merge into the original would bring. */
val GitSnapshot.mergeKey: String
    get() = "$branch|$ahead|${onlyHere?.head.orEmpty()}"

/** With the files left behind as Git lists them now. */
fun CopyMerge.leaving(snapshot: GitSnapshot?): CopyMerge =
    if (snapshot == null) this else copy(uncommitted = snapshot.files.distinctBy { it.path }.size)

val Project.copyItem: String get() = if (worktree) "worktree" else "copy"
