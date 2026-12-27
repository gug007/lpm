package cx.lpm.mobile.feature.terminal.history

import cx.lpm.mobile.core.model.HistoryItem
import kotlinx.serialization.json.JsonObject

/** What the History sheet lists: a project's prompts or every one's, searched and filtered. */
data class HistoryQuery(
    val project: String? = null,
    val search: String? = null,
    val favoritesOnly: Boolean = false,
    val folder: String? = null,
    /** The Mac lists drafts among the rest; the sheet shows only them. */
    val draftsOnly: Boolean = false
) {
    /** Which sends of a prompt its row stands for. */
    val scope: String get() = if (project == null) "all" else "project"

    fun shown(items: List<HistoryItem>): List<HistoryItem> =
        if (draftsOnly) items.filter { it.isDraft } else items
}

/** A message as the Mac gave it on deleting it, and the list it was deleted from. */
data class DeletedMessage(val message: JsonObject, val query: HistoryQuery)

/** What the History sheet's toast says. */
sealed interface HistoryNotice {
    /** Deleted a moment ago: Undo hands them back to the Mac as it gave them. */
    data class Deleted(val messages: List<DeletedMessage>) : HistoryNotice

    data class DeleteFailed(val error: String) : HistoryNotice

    data class RestoreFailed(val error: String) : HistoryNotice
}

/** [items] with a deleted message back in its place; the same when it comes with a later page. */
internal fun putBack(
    items: List<HistoryItem>,
    item: HistoryItem,
    hasMore: Boolean
): List<HistoryItem> {
    if (items.any { it.id == item.id }) return items
    val at = items.indexOfFirst { it.at < item.at || (it.at == item.at && it.seq < item.seq) }
    return when {
        at >= 0 -> items.take(at) + item + items.drop(at)
        hasMore -> items
        else -> items + item
    }
}
