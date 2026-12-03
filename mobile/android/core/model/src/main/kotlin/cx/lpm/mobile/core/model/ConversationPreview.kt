package cx.lpm.mobile.core.model

/** What a turn the agent is still working on shows: the desktop's conversation/preview.ts. */
object ConversationPreview {
    /** The edit whose diff shows under its line: the newest, so a wrong change is caught as it lands. */
    fun edit(items: List<ConversationItem>): String? {
        for (item in items.asReversed()) {
            if (item.prompt != null) return null
            val tool = item.tool ?: continue
            if (tool.what == "edit" && tool.path.isNotEmpty() &&
                tool.state != ConversationTool.State.Failed
            ) {
                return item.id
            }
        }
        return null
    }
}
