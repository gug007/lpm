package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A commit a git hook stopped, as the Mac read it (PROTOCOL.md, `gitCommit`'s
 * `hookFailure`; iOS `CommitHookFailure`): the desktop's `HookFailure`.
 */
data class CommitHookFailure(
    /** The hook's name as git calls it: "pre-commit", "commit-msg". */
    val hook: String,
    /** What it found in a few words, when its output says. */
    val summary: String?,
    /** What it printed, without colours. */
    val output: String,
    /** The picked files the hook rewrote (a formatter) and left unstaged. */
    val changed: List<String>,
    /**
     * The project's folder on the Mac, which the paths it printed start with; empty from a
     * Mac that doesn't say.
     */
    val root: String = "",
    /** The commit's files, by which the preview names the ones it's about. */
    val files: List<String> = emptyList()
) {
    /** The lines the folded output shows (the desktop's `outputPreview`). */
    val preview: List<CommitHookLine> = hookPreview(output, root, files)

    val lineCount: Int = if (output.isEmpty()) 0 else output.count { it == '\n' } + 1

    /**
     * What an agent asked to fix the hook's findings is told: the commit it stopped,
     * what it printed, and to commit again with the hook running (the desktop's
     * `commitHookPrompt`). Of the [partial] files only some changes were in the commit,
     * which committing the files again would lose.
     */
    fun prompt(message: String, files: List<String>, partial: List<String> = emptyList()): String {
        val subject = message.trimmingWhitespace().split("\n").first()
        val found = summary?.let { " It found: $it." }.orEmpty()
        val printed = output.split("\n").takeLast(PROMPT_LINES).joinToString("\n")
        val lines = mutableListOf(
            "I tried to commit with the message \"$subject\", and the $hook hook stopped " +
                "it.$found What it printed:",
            "",
            "```",
            printed,
            "```",
            "",
            if (partial.isEmpty()) {
                "Fix what it found, then commit the same files again with the same message. " +
                    "Let the hook run: don't skip it with --no-verify."
            } else {
                "Fix what it found and leave the changes uncommitted, so I can commit again."
            }
        )
        if (files.isNotEmpty()) lines += listOf("", "Files in the commit:") + fileList(files)
        if (partial.isNotEmpty()) {
            lines += listOf(
                "",
                "Only some of the changes in these were in the commit; the rest are for later:"
            ) + fileList(partial)
        }
        return lines.joinToString("\n")
    }

    private fun fileList(files: List<String>): List<String> {
        val shown = files.take(PROMPT_FILES).map { "- $it" }
        if (files.size <= PROMPT_FILES) return shown
        return shown + "- and ${files.size - PROMPT_FILES} more"
    }

    companion object {
        private const val PROMPT_FILES = 30
        private const val PROMPT_LINES = 120

        /** Null without a hook's name: an older Mac, or a commit no hook stopped. */
        fun parse(o: JsonObject?): CommitHookFailure? {
            val hook = o?.string("hook")?.takeIf { it.isNotEmpty() } ?: return null
            return CommitHookFailure(
                hook = hook,
                summary = o.string("summary")?.takeIf { it.isNotEmpty() },
                output = o.string("output").orEmpty(),
                changed = o.strings("changed").orEmpty(),
                root = o.string("root").orEmpty()
            )
        }
    }
}
