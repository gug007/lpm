package cx.lpm.mobile.feature.terminal.history

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.historyCreateFolder
import cx.lpm.mobile.core.data.client.historyDelete
import cx.lpm.mobile.core.data.client.historyDeleteFolder
import cx.lpm.mobile.core.data.client.historyRenameFolder
import cx.lpm.mobile.core.data.client.historyRestore
import cx.lpm.mobile.core.data.client.historySaveDraft
import cx.lpm.mobile.core.data.client.historySetFolder
import cx.lpm.mobile.core.data.client.historyToggleFavorite
import cx.lpm.mobile.core.data.client.requestHistoryFolders
import cx.lpm.mobile.core.data.client.requestHistoryQuery
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.HistoryCursor
import cx.lpm.mobile.core.model.HistoryFolder
import cx.lpm.mobile.core.model.HistoryItem
import java.text.Collator
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

data class HistoryState(
    val items: List<HistoryItem> = emptyList(),
    val hasMore: Boolean = false,
    val loading: Boolean = false,
    val loadingMore: Boolean = false,
    val folders: List<HistoryFolder> = emptyList(),
    /** What a search that found nothing in its project matches in every one. */
    val elsewhere: HistoryElsewhere? = null,
    val notice: HistoryNotice? = null
)

/**
 * The message-history screen's data (paged `historyQuery`). A reply carries no echo
 * of its parameters, so each request queues a generation saying whether its reply
 * replaces (first page), appends (next page) or counts matches in the other projects;
 * replies come back in request order, and only the newest generation's may change the
 * list.
 */
class HistoryStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(HistoryState())
    val state: StateFlow<HistoryState> = mutable.asStateFlow()

    private enum class Page { First, Next, Elsewhere }

    private data class Pending(val generation: Int, val page: Page)

    private var query = HistoryQuery()
    private var generation = 0
    private val pending = ArrayDeque<Pending>()

    // Whether the screen is open, so a reconnect re-issues its query.
    private var active = false

    // The list moved on from the one a message came back to: it's asked for again.
    private var reloads = false

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onHistoryQuery = ::applyPage
        client.onHistorySaveDraft = {}
        client.onHistoryToggleFavorite = { id, favorite, error ->
            if (error == null) updateItem(id) { it.copy(favorite = favorite) }
        }
        client.onHistoryMutated = { _, _ -> this.client?.requestHistoryFolders() }
        client.onHistoryDeleted = ::deleted
        client.onHistoryRestored = ::restored
        client.onHistoryFolders = { folders -> mutable.update { it.copy(folders = folders) } }
        client.onHistoryCreateFolder = { folder, _ ->
            if (folder != null) {
                mutable.update { s ->
                    if (s.folders.any { it.id == folder.id }) return@update s
                    s.copy(folders = (s.folders + folder).sorted())
                }
            }
        }
    }

    override fun reset() {
        mutable.value = HistoryState()
        query = HistoryQuery()
        reloads = false
        generation = 0
        pending.clear()
        active = false
    }

    /** The socket was replaced: a lost reply can't wedge the paging queue; re-ask what's open. */
    override fun onConnectionReset() {
        pending.clear()
        mutable.update { it.copy(loadingMore = false) }
        if (active) {
            reload()
        } else {
            mutable.update { it.copy(loading = false) }
        }
    }

    fun loadFirst(
        project: String?,
        search: String?,
        favoritesOnly: Boolean,
        folder: String?,
        draftsOnly: Boolean = false
    ) {
        query = HistoryQuery(project, search, favoritesOnly, folder, draftsOnly)
        reload()
    }

    private fun reload() {
        active = true
        mutable.update { it.copy(loading = true, loadingMore = false, elsewhere = null) }
        generation += 1
        ask(Page.First, query)
    }

    private fun ask(page: Page, query: HistoryQuery, after: HistoryItem? = null) {
        pending.addLast(Pending(generation, page))
        client?.requestHistoryQuery(
            query.project,
            query.search,
            query.favoritesOnly,
            query.folder,
            after?.let { HistoryCursor(it.at, it.seq, it.machine) }
        )
    }

    fun loadMore() {
        val s = state.value
        val last = s.items.lastOrNull() ?: return
        if (!s.hasMore || s.loading || s.loadingMore) return
        mutable.update { it.copy(loadingMore = true) }
        generation += 1
        ask(Page.Next, query, after = last)
    }

    /**
     * The project has nothing the search matches: the same search runs in every project,
     * for the count its way there shows.
     */
    private fun searchElsewhere(after: HistoryItem? = null) {
        val s = state.value
        if (query.project == null || query.search.isNullOrEmpty() || s.elsewhere != null) return
        if (s.hasMore || query.shown(s.items).isNotEmpty()) return
        ask(Page.Elsewhere, query.copy(project = null), after)
    }

    private fun countElsewhere(items: List<HistoryItem>, hasMore: Boolean) {
        val count = query.shown(items).size
        val last = items.lastOrNull()
        if (count == 0 && hasMore && last != null) return searchElsewhere(after = last)
        val found = HistoryElsewhere(query.search.orEmpty(), count, hasMore)
        mutable.update { it.copy(elsewhere = found) }
    }

    /** The screen closed: its query is no longer live, and a straggler reply can't spin it. */
    fun screenDidClose() {
        active = false
        pending.clear()
        mutable.update { it.copy(loading = false, loadingMore = false, notice = null) }
    }

    fun loadFolders() {
        client?.requestHistoryFolders()
    }

    /** [draft] is the saved draft the prompt was opened from, updated instead of saved twice. */
    fun saveDraft(
        message: String,
        project: String?,
        id: String?,
        label: String?,
        draft: String? = null
    ) {
        client?.historySaveDraft(message, project, id, label, images = null, draft = draft)
    }

    fun toggleFavorite(id: String) {
        val item = state.value.items.firstOrNull { it.id == id }
        if (item != null) {
            val nowFavorite = !item.favorite
            // Unfavoriting while viewing Favorites drops the row.
            if (query.favoritesOnly && !nowFavorite) {
                removeItem(id)
            } else {
                updateItem(id) { it.copy(favorite = nowFavorite) }
            }
        }
        client?.historyToggleFavorite(id, query.scope)
    }

    fun delete(id: String) {
        removeItem(id)
        client?.historyDelete(id, query.scope)
    }

    /** [message] is null where there's nothing to put back: an older Mac's answer too. */
    private fun deleted(message: JsonObject?, error: String?) {
        client?.requestHistoryFolders()
        if (!active) return
        if (error != null) {
            mutable.update { it.copy(notice = HistoryNotice.DeleteFailed(error)) }
            return reload()
        }
        val s = state.value
        if (!s.loading && !s.loadingMore) searchElsewhere()
        val gone = DeletedMessage(message ?: return, query)
        mutable.update { s ->
            val before = (s.notice as? HistoryNotice.Deleted)?.messages.orEmpty()
            s.copy(notice = HistoryNotice.Deleted(before + gone))
        }
    }

    fun undoDelete() {
        val gone = (state.value.notice as? HistoryNotice.Deleted)?.messages ?: return
        dismissNotice()
        for (deleted in gone) {
            val s = state.value
            if (deleted.query != query || s.loading || s.loadingMore) {
                reloads = true
            } else {
                val item = HistoryItem.parse(deleted.message)
                mutable.update { it.copy(items = putBack(it.items, item, it.hasMore)) }
            }
            client?.historyRestore(deleted.message)
        }
    }

    private fun restored(error: String?) {
        client?.requestHistoryFolders()
        if (!active) return
        if (error != null) {
            mutable.update { it.copy(notice = HistoryNotice.RestoreFailed(error)) }
        }
        if (error != null || reloads) reload()
        reloads = false
    }

    fun dismissNotice() = mutable.update { it.copy(notice = null) }

    fun setFolder(id: String, folder: String?) {
        if (state.value.items.any { it.id == id }) {
            val viewing = query.folder
            // Moving a message out of the folder being viewed drops the row.
            if (viewing != null && folder != viewing) {
                removeItem(id)
            } else {
                updateItem(id) { it.copy(folder = folder) }
            }
        }
        client?.historySetFolder(id, folder, query.scope)
    }

    fun createFolder(name: String) {
        client?.historyCreateFolder(name)
    }

    val canRenameFolder: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.HISTORY_RENAME_FOLDER_FEATURE) == true

    fun renameFolder(id: String, name: String) {
        mutable.update { s ->
            s.copy(
                folders = s.folders.map { if (it.id == id) it.copy(name = name) else it }.sorted()
            )
        }
        client?.historyRenameFolder(id, name)
    }

    fun deleteFolder(id: String) {
        mutable.update { s -> s.copy(folders = s.folders.filterNot { it.id == id }) }
        client?.historyDeleteFolder(id, name = null)
    }

    private fun applyPage(items: List<HistoryItem>, hasMore: Boolean) {
        val request = pending.removeFirstOrNull() ?: return
        // A superseded filter's reply is dropped; the newest one, after it in order,
        // clears the loading flags.
        if (request.generation != generation) return
        if (request.page == Page.Elsewhere) return countElsewhere(items, hasMore)
        mutable.update {
            it.copy(
                items = if (request.page == Page.Next) it.items + items else items,
                hasMore = hasMore,
                loading = false,
                loadingMore = false
            )
        }
        searchElsewhere()
    }

    private fun updateItem(id: String, change: (HistoryItem) -> HistoryItem) = mutable.update { s ->
        s.copy(items = s.items.map { if (it.id == id) change(it) else it })
    }

    private fun removeItem(id: String) = mutable.update { s ->
        s.copy(
            items = s.items.filterNot {
                it.id ==
                    id
            }
        )
    }

    private companion object {
        val byName: Collator = Collator.getInstance().apply { strength = Collator.SECONDARY }

        fun List<HistoryFolder>.sorted() = sortedWith(compareBy(byName) { it.name })
    }
}
