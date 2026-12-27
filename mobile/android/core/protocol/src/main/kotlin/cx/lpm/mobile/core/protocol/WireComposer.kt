package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.HistoryCursor
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** The composer: autocomplete, AI actions and rewrites, draft sync and message history. */
sealed interface WireComposer {
    fun slash(id: String, project: String): String = frame("slash") {
        put("id", id)
        put("project", project)
    }

    fun mentions(project: String): String = frame("mentions") { put("project", project) }

    fun history(project: String, q: String): String = frame("history") {
        put("project", project)
        put("q", q)
    }

    /** [draft] is the saved draft the prompt was opened from, which this message then is. */
    fun historyAdd(
        project: String,
        id: String,
        label: String,
        text: String,
        draft: String? = null
    ): String = frame("historyAdd") {
        put("project", project)
        put("id", id)
        put("label", label)
        put("text", text)
        if (draft != null) put("draft", draft)
    }

    fun composerActions(): String = frame("composerActions")

    fun composerDraft(id: String, text: String): String = frame("composerDraft") {
        put("id", id)
        put("text", text)
    }

    fun transform(
        reqId: String,
        project: String,
        instruction: String,
        text: String,
        variants: Int
    ): String = frame("transform") {
        put("reqId", reqId)
        put("project", project)
        put("instruction", instruction)
        put("text", text)
        put("variants", variants)
    }

    fun historyQuery(
        project: String?,
        search: String?,
        favoritesOnly: Boolean,
        folder: String?,
        before: HistoryCursor?
    ): String = frame("historyQuery") {
        putNonEmpty("project", project)
        putNonEmpty("search", search)
        if (favoritesOnly) put("favoritesOnly", true)
        putNonEmpty("folder", folder)
        if (before != null) {
            putJsonObject("before") {
                put("at", before.at)
                put("seq", before.seq)
                before.machine?.let { put("machine", it) }
            }
        }
    }

    fun historySaveDraft(
        message: String,
        project: String?,
        id: String?,
        label: String?,
        images: Map<String, String>?,
        draft: String? = null
    ): String = frame("historySaveDraft") {
        put("message", message)
        putNonEmpty("project", project)
        putNonEmpty("id", id)
        putNonEmpty("label", label)
        if (!images.isNullOrEmpty()) putStringMap("images", images)
        if (draft != null) put("draft", draft)
    }

    /** [scope] says which sends of the prompt it's for: "project", or "all" of them. */
    fun historyToggleFavorite(id: String, scope: String): String = frame("historyToggleFavorite") {
        put("id", id)
        put("scope", scope)
    }

    fun historySetFolder(id: String, folder: String?, scope: String): String =
        frame("historySetFolder") {
            put("id", id)
            put("scope", scope)
            putNonEmpty("folder", folder)
        }

    fun historyDelete(id: String, scope: String): String = frame("historyDelete") {
        put("id", id)
        put("scope", scope)
    }

    /** Undo of a delete: [message] is its answer's `deleted`, unchanged. */
    fun historyRestore(message: JsonObject): String = frame("historyRestore") {
        put("message", message)
    }

    fun historyFolders(): String = frame("historyFolders")

    fun historyCreateFolder(name: String): String = frame("historyCreateFolder") {
        put("name", name)
    }

    fun historyRenameFolder(id: String, name: String): String = frame("historyRenameFolder") {
        put("id", id)
        put("name", name)
    }

    fun historyDeleteFolder(id: String?, name: String?): String = frame("historyDeleteFolder") {
        putNonEmpty("id", id)
        putNonEmpty("name", name)
    }
}
