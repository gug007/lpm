package cx.lpm.mobile.core.model

/** What rewinding to before a prompt goes back over: the desktop's conversation/rewind.ts. */
object ConversationRewind {
    /**
     * [item]: the prompt's entry, which the conversation stops short of once rewound.
     * [skip]: later prompts that read the same, to pass on the way up Claude's list.
     * [ran]: it ran commands since, and what they changed a rewind leaves.
     * [paths]: the files the agent edited since.
     * [checkpoint]: lpm's copy of the files from before the prompt's turn, kept only when
     * it holds every one of [paths]: lpm puts them back, Claude only the conversation.
     * [files]: what lpm puts back for it. [images]: the pictures the prompt holds.
     */
    data class Plan(
        val item: String,
        val prompt: String,
        val skip: Int,
        val changed: Int,
        val ran: Boolean = false,
        val paths: List<String> = emptyList(),
        val checkpoint: String? = null,
        val files: Files? = null,
        val images: Int = 0
    ) {
        /** Files going back to before the prompt puts back. */
        val count: Int get() = files?.count ?: changed
    }

    /**
     * [whole]: every file goes back, what was changed outside the chat included, as the
     * chat's changes won't come off alone. [others]: another tab's agent has worked in the
     * folder since.
     */
    data class Files(val count: Int, val whole: Boolean, val others: Boolean)

    fun plan(items: List<ConversationItem>, id: String): Plan? {
        val at = items.indexOfFirst { it.id == id }
        val prompt = items.getOrNull(at)?.prompt?.takeIf { it.isNotBlank() } ?: return null
        val later = items.drop(at + 1)
        val line = firstLine(prompt)
        val skip = later.count { item -> item.prompt?.let(::firstLine) == line }
        val paths = editedPaths(later)
        val ran = later.any { it.tool?.what == "run" }
        val images = (items[at].kind as? ConversationItem.Kind.Prompt)?.images ?: 0
        return Plan(
            id,
            prompt,
            skip,
            paths.size,
            ran,
            paths,
            items[at].checkpoint,
            images = images
        )
    }

    /**
     * The files finished edits among [items] changed, each once: those of [changes], where
     * they were added up already.
     */
    fun editedPaths(
        items: List<ConversationItem>,
        changes: ConversationChanges? = null
    ): List<String> = changes?.files?.map { it.path } ?: items.mapNotNull(::editedPath).distinct()

    /** A prompt Claude's /rewind can go back to before, and the files changed since. */
    data class Choice(val item: ConversationItem, val changed: Int)

    /** The prompts Claude's /rewind lists, newest first. */
    fun choices(items: List<ConversationItem>): List<Choice> {
        val changed = mutableSetOf<String>()
        val choices = mutableListOf<Choice>()
        for (item in items.asReversed()) {
            editedPath(item)?.let(changed::add)
            item.prompt?.takeIf(::rewindsTo)?.let { choices += Choice(item, changed.size) }
        }
        return choices
    }

    /** Claude lists what was typed to it, shell lines included, but not its own commands. */
    fun rewindsTo(text: String): Boolean =
        text.isNotBlank() && PromptPieces.leadingCommand(text.trim()) == null

    /** The file a finished edit changed. */
    private fun editedPath(item: ConversationItem): String? =
        item.tool?.takeIf { it.what == "edit" && it.state == ConversationTool.State.Done }
            ?.path?.takeIf { it.isNotEmpty() }

    fun firstLine(text: String): String =
        text.lineSequence().firstOrNull { it.isNotBlank() }.orEmpty().trim()
}
