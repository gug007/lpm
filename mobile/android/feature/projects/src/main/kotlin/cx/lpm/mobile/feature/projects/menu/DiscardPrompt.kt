package cx.lpm.mobile.feature.projects.menu

import cx.lpm.mobile.core.model.GitFile

/**
 * Discard all changes, asked file by file (iOS `DiscardPrompt`). [project] is what they're
 * in, by the name it shows.
 */
data class DiscardPrompt(val files: List<GitFile>, val project: String) {
    private val what: String get() = if (files.size == 1) "1 file" else "${files.size} files"

    val title: String
        get() = if (files.isEmpty()) {
            "Discard all changes in $project?"
        } else {
            "Discard changes to $what in $project?"
        }

    val confirm: String get() = if (files.isEmpty()) "Discard changes" else "Discard $what"

    val message: String
        get() {
            if (files.isEmpty()) return UNDO
            val names = files.take(LISTED).map { it.path.substringAfterLast('/') }
            val more = listOfNotNull(
                "and ${files.size - LISTED} more".takeIf { files.size > LISTED }
            )
            return (names + more).joinToString("\n") + "\n\n" + newFiles + UNDO
        }

    /** What it does to the files the last commit doesn't have. */
    private val newFiles: String
        get() {
            val new = files.count { it.isNew }
            return when {
                new == 0 -> ""

                new < files.size ->
                    "$new of them ${if (new == 1) "is" else "are"} new and will be deleted. "

                new == 1 -> "It is new and will be deleted. "

                else -> "${if (new == 2) "Both" else "All $new"} are new and will be deleted. "
            }
        }

    private companion object {
        /** A dialog has room for a few names; the rest are counted. */
        const val LISTED = 6
        const val UNDO = "lpm keeps a copy on the Mac for 7 days, so you can undo it."
    }
}
