package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One change of a file (iOS `CommitChange`): a run of added and removed lines, and the
 * unchanged ones around it. [oldStart] is the line of the last commit's version it starts
 * at, [newStart] the line of the file.
 */
data class CommitChange(
    val oldStart: Int,
    val newStart: Int,
    val removed: List<String> = emptyList(),
    val added: List<String> = emptyList(),
    val before: List<String> = emptyList(),
    val after: List<String> = emptyList()
) {
    /** The change alone as a diff, to show it like any other. */
    val diff: String
        get() {
            val around = before.size + after.size
            val header = "@@ -${oldStart - before.size},${removed.size + around} " +
                "+${newStart - before.size},${added.size + around} @@"
            val lines = before.map { " $it" } + removed.map { "-$it" } +
                added.map { "+$it" } + after.map { " $it" }
            return (listOf(header) + lines).joinToString("\n")
        }
}

/**
 * A changed file as its separate changes (`gitFileParts`), the desktop commit window's
 * ticks. [stamp] is the two versions the changes are between, which a commit hands back.
 */
data class CommitFileChanges(
    val stamp: String,
    val changes: List<CommitChange>,
    /** Its permissions changed too, which go in only with all of its changes. */
    val modeChanged: Boolean = false
) {
    /** `@@ -12,6 +14,8 @@` as its four numbers. */
    data class Hunk(val oldStart: Int, val oldCount: Int, val newStart: Int, val newCount: Int)

    companion object {
        private const val CONTEXT = 2

        /**
         * Null for a file that only goes in whole, and for a diff that doesn't split the
         * way the Mac split it: the ticks go by number.
         */
        fun parse(o: JsonObject?): CommitFileChanges? {
            val stamp = o?.string("stamp") ?: return null
            val changes = changes(o.string("diff") ?: return null)
            if (changes.size != o.int("parts")) return null
            return CommitFileChanges(stamp, changes, o.bool("modeChanged") ?: false)
        }

        fun changes(diff: String): List<CommitChange> = Reader().read(diff)

        fun header(line: String): Hunk? {
            if (!line.startsWith("@@ -")) return null
            val words = line.split(' ', limit = 4)
            if (words.size < 3) return null
            val (old, oldCount) = side(words[1]) ?: return null
            val (new, newCount) = side(words[2]) ?: return null
            return Hunk(old, oldCount, new, newCount)
        }

        private fun side(word: String): Pair<Int, Int>? {
            val numbers = word.drop(1).split(',')
            val at = numbers[0].toIntOrNull() ?: return null
            return at to (numbers.getOrNull(1)?.let { it.toIntOrNull() ?: 0 } ?: 1)
        }
    }

    private class Reader {
        private class Run(val oldStart: Int, val newStart: Int, val before: List<String>) {
            val removed = mutableListOf<String>()
            val added = mutableListOf<String>()
            val after = mutableListOf<String>()
        }

        private val found = mutableListOf<Run>()
        private var oldNo = 0
        private var oldLeft = 0
        private var newNo = 0
        private var newLeft = 0

        // The change the last line was in, the hunk's last one, and the unchanged lines
        // up to here.
        private var open: Run? = null
        private var last: Run? = null
        private var unchanged = emptyList<String>()

        fun read(diff: String): List<CommitChange> {
            for (line in diff.split('\n')) {
                when {
                    oldLeft <= 0 && newLeft <= 0 -> header(line)?.let(::start)
                    line.startsWith("\\") -> Unit
                    line.startsWith("+") || line.startsWith("-") -> changed(line)
                    else -> unchanged(line.drop(1))
                }
            }
            return found.map {
                CommitChange(it.oldStart, it.newStart, it.removed, it.added, it.before, it.after)
            }
        }

        private fun start(hunk: Hunk) {
            oldNo = hunk.oldStart
            oldLeft = hunk.oldCount
            newNo = hunk.newStart
            newLeft = hunk.newCount
            open = null
            last = null
            unchanged = emptyList()
        }

        private fun unchanged(text: String) {
            open = null
            last?.after?.let { if (it.size < CONTEXT) it += text }
            unchanged = (unchanged + text).takeLast(CONTEXT)
            oldNo++
            oldLeft--
            newNo++
            newLeft--
        }

        private fun changed(line: String) {
            val run = open ?: Run(oldNo, newNo, unchanged).also {
                found += it
                open = it
                last = it
                unchanged = emptyList()
            }
            if (line[0] == '+') {
                run.added += line.drop(1)
                newNo++
                newLeft--
            } else {
                run.removed += line.drop(1)
                oldNo++
                oldLeft--
            }
        }
    }
}
