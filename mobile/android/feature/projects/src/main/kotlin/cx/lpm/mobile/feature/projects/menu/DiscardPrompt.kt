package cx.lpm.mobile.feature.projects.menu

/** Discard all changes, asked file by file (iOS `DiscardPrompt`). */
data class DiscardPrompt(val paths: List<String>) {
    private val what: String get() = if (paths.size == 1) "1 file" else "${paths.size} files"

    val title: String
        get() = if (paths.isEmpty()) "Discard all changes?" else "Discard changes to $what?"

    val confirm: String get() = if (paths.isEmpty()) "Discard changes" else "Discard $what"

    val message: String
        get() {
            if (paths.isEmpty()) return UNDO
            val names = paths.take(LISTED).map { it.substringAfterLast('/') }
            val more = listOfNotNull(
                "and ${paths.size - LISTED} more".takeIf { paths.size > LISTED }
            )
            return (names + more).joinToString("\n") + "\n\n" + UNDO
        }

    private companion object {
        /** A dialog has room for a few names; the rest are counted. */
        const val LISTED = 6
        const val UNDO = "lpm keeps a copy on the Mac for 7 days, so you can undo it."
    }
}
