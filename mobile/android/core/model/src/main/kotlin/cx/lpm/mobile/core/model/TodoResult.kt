package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** What the run of a to-do to review left (iOS `TodoResult`, `todoResult` in PROTOCOL.md). */
data class TodoResult(
    val id: String,
    /** Where it ran, a copy's name for a run in one; "" once that's gone. */
    val project: String = "",
    /** The open tab its agent is in; "" when it's closed. */
    val tab: String = "",
    val answer: String? = null,
    val changes: Changes? = null
) {
    /**
     * How much it changed, or how much is uncommitted where it ran when the Mac can't tell
     * the two apart.
     */
    data class Changes(
        val files: Int,
        val added: Int,
        val removed: Int,
        val ofRun: Boolean,
        /** There's something to open in Review Changes. */
        val uncommitted: Boolean
    )

    /** Where Open Tab goes, while there's a tab to open. */
    val tabRef: Pair<String, String>?
        get() = if (project.isEmpty() || tab.isEmpty()) null else project to tab

    companion object {
        private const val LONG_LINES = 8
        private const val LONG_TEXT = 480

        /** An answer long enough to be cut until Show more, as the desktop's card cuts it. */
        fun isLong(answer: String): Boolean =
            answer.length > LONG_TEXT || answer.count { it == '\n' } >= LONG_LINES

        fun parse(o: JsonObject): TodoResult = TodoResult(
            id = o.string("id").orEmpty(),
            project = o.string("project").orEmpty(),
            tab = o.string("tab").orEmpty(),
            answer = o.string("answer"),
            changes = o.obj("changes")?.let { c ->
                Changes(
                    files = c.int("files") ?: return@let null,
                    added = c.int("added") ?: 0,
                    removed = c.int("removed") ?: 0,
                    ofRun = c.bool("run") ?: false,
                    uncommitted = c.bool("uncommitted") ?: false
                )
            }
        )
    }
}
