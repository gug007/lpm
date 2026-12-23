package cx.lpm.mobile.core.model

/**
 * How a tick finds its change again once the file has changed: the same lines in the same
 * place, or, after a hook reformatted them, the place alone.
 */
enum class CommitCarry { Text, Place }

/** The changes ticked in one file, as the desktop's commit window keeps them. */
data class CommitPick(
    val path: String,
    val stamp: String,
    val ticked: Set<Int>,
    val changes: List<CommitChange>
) {
    /** The ticks on another version of the file; [lost] when one has no change to go to. */
    data class Carried(val pick: CommitPick, val lost: Boolean)

    /** The file goes in without some of its changes. */
    val leavesSome: Boolean get() = ticked.size < changes.size

    /** "1 of 2 changes", while it leaves some. */
    val leftText: String?
        get() = if (leavesSome) "${ticked.size} of ${changes.size} changes" else null

    val added: Int get() = ticked.sumOf { changes[it].added.size }
    val removed: Int get() = ticked.sumOf { changes[it].removed.size }

    fun carried(file: CommitFileChanges, by: CommitCarry): Carried {
        if (file.stamp == stamp) return Carried(this, lost = false)
        val kept = ticked.mapNotNullTo(mutableSetOf()) { i ->
            val was = changes[i]
            val at = file.changes.indexOfFirst {
                it.oldStart == was.oldStart && it.removed.size == was.removed.size
            }
            val now = file.changes.getOrNull(at) ?: return@mapNotNullTo null
            val same = now.removed == was.removed && now.added == was.added
            at.takeIf { same || by == CommitCarry.Place }
        }
        return Carried(CommitPick(path, file.stamp, kept, file.changes), kept.size < ticked.size)
    }
}

/** The changes that go in: [pick]'s ticks on this version of the file, else all or none. */
fun CommitFileChanges.ticked(pick: CommitPick?, included: Boolean): Set<Int> =
    pick?.carried(this, CommitCarry.Text)?.pick?.ticked
        ?: if (included) changes.indices.toSet() else emptySet()
