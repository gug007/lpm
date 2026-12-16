package cx.lpm.mobile.core.model

/** What a turn the agent is still working on shows: the desktop's conversation/preview.ts. */
object ConversationPreview {
    /** The edit whose diff shows under its line: the newest, so a wrong change is caught as it lands. */
    fun edit(items: List<ConversationItem>): String? {
        for (item in items.asReversed()) {
            if (item.startsTurn) return null
            if (item.tool?.showsDiff == true) return item.id
        }
        return null
    }
}

/** An edit whose diff can show under its line. */
val ConversationTool.showsDiff: Boolean
    get() = what == "edit" && path.isNotEmpty() && state != ConversationTool.State.Failed
