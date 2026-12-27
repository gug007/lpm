package cx.lpm.mobile.core.model

/**
 * The two versions of a conflicted file by the branches they come from: the one being
 * worked on, and the one coming in (the desktop's `conflictSides.ts`).
 */
data class GitConflictSides(val keep: Name, val take: Name) {
    /** [name] is the branch in full, [short] as much of it as a button takes. */
    data class Name(val side: GitConflictSide, val name: String, val short: String)

    /** The side's branch, as short as a button takes it. */
    fun name(side: GitConflictSide): String = if (keep.side == side) keep.short else take.short

    companion object {
        private const val LONGEST = 20

        fun of(merge: GitMergeState, into: String): GitConflictSides =
            of(merge.source, merge.branch, merge.rebasing, into)

        /**
         * A rebase puts the branch's own commits on top of the other's, so there Git calls
         * the branch being worked on "theirs".
         */
        fun of(source: String, branch: String, rebasing: Boolean, into: String): GitConflictSides {
            val mine = listOf(branch, into).firstOrNull(String::isNotEmpty) ?: "this branch"
            val other = source.ifEmpty { "incoming" }
            val (keepShort, takeShort) = short(mine, other)
            val same = mine == other
            return GitConflictSides(
                keep = Name(
                    if (rebasing) GitConflictSide.Theirs else GitConflictSide.Ours,
                    if (same) keepShort else mine,
                    keepShort.middleTruncated(LONGEST)
                ),
                take = Name(
                    if (rebasing) GitConflictSide.Ours else GitConflictSide.Theirs,
                    if (same) takeShort else other,
                    takeShort.middleTruncated(LONGEST)
                )
            )
        }

        private fun short(mine: String, other: String): Pair<String, String> {
            val a = mine.substringAfterLast('/')
            val b = other.substringAfterLast('/')
            return when {
                a != b -> a to b

                // A pull merges a branch into its own copy here, both of one name.
                other.endsWith("/$mine") -> a to other.dropLast(mine.length) + a

                mine == other -> "local $a" to "remote $a"

                else -> mine to other
            }
        }
    }
}

/**
 * Its middle cut out, so both ends stay readable: a branch's prefix says what kind it is,
 * and its ending tells it from its siblings.
 */
fun String.middleTruncated(longest: Int): String {
    if (length <= longest) return this
    val kept = longest - 1
    val head = (kept * HEAD_SHARE).toInt()
    return "${take(head)}…${takeLast(kept - head)}"
}

private const val HEAD_SHARE = 0.45
