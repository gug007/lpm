package cx.lpm.mobile.core.model

/**
 * A turn's items, each edit marked [ConversationTool.sharesName] when the turn edited
 * another file of the same name, so its line says which folder it's in (the desktop's
 * conversation/sharedNames.ts).
 */
internal fun markSharedNames(turn: List<ConversationItem>): List<ConversationItem> {
    fun edited(item: ConversationItem) =
        item.tool?.takeIf { it.what == "edit" && it.path.isNotEmpty() }

    val shared = turn.mapNotNull { edited(it)?.path }.distinct()
        .groupBy { it.substringAfterLast('/') }
        .filterValues { it.size > 1 }
    if (shared.isEmpty()) return turn
    return turn.map { item ->
        val edit = edited(item)
        if (edit == null || edit.path.substringAfterLast('/') !in shared) return@map item
        item.copy(kind = ConversationItem.Kind.Tool(edit.copy(sharesName = true)))
    }
}
