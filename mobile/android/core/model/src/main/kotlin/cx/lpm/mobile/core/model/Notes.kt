package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

// Notes wire types. Every timestamp here is unix MILLISECONDS — session memory's
// `updatedAt` is seconds.

/**
 * One notebook chat. Pinned chats lead the list; `updatedAt` orders each group (most
 * recent first). A Mac that doesn't pin chats sends no `pinned`.
 */
data class NoteChat(
    val id: String,
    val title: String,
    val createdAt: Long,
    val updatedAt: Long,
    val pinned: Boolean = false
) {
    companion object {
        fun parse(o: JsonObject): NoteChat = NoteChat(
            id = o.string("id").orEmpty(),
            title = o.string("title").orEmpty(),
            createdAt = o.long("createdAt") ?: 0,
            updatedAt = o.long("updatedAt") ?: 0,
            pinned = o.bool("pinned") ?: false
        )

        /**
         * The Mac's list order: pinned chats first, each group most recently updated
         * first, ids breaking a tie as its query does.
         */
        fun ordered(chats: List<NoteChat>): List<NoteChat> = chats.sortedWith(
            compareByDescending<NoteChat> { it.pinned }
                .thenByDescending { it.updatedAt }
                .thenBy { it.id }
        )
    }
}

/**
 * One note. The wire key for the timestamp is `ts`; `editedAt` and `attachments`
 * are omitted entirely when unset, hence the nullables.
 */
data class NoteMessage(
    val id: String,
    val chatId: String,
    val ts: Long,
    val text: String,
    val editedAt: Long?,
    val attachments: List<NoteAttachment>?
) {
    companion object {
        fun parse(o: JsonObject): NoteMessage = NoteMessage(
            id = o.string("id").orEmpty(),
            chatId = o.string("chatId").orEmpty(),
            ts = o.long("ts") ?: 0,
            text = o.string("text").orEmpty(),
            editedAt = o.long("editedAt"),
            attachments = o.objects("attachments")?.map(NoteAttachment::parse)
        )
    }
}

/**
 * One attached file. `hash` is the sha256 of the plaintext and the key
 * `notesAttachment` takes; `size` is the real byte length, so the phone can refuse
 * a fetch above the link's per-file cap without asking for it.
 */
data class NoteAttachment(val hash: String, val name: String, val size: Int, val mimeType: String) {
    val id: String get() = hash

    companion object {
        fun parse(o: JsonObject): NoteAttachment = NoteAttachment(
            hash = o.string("hash").orEmpty(),
            name = o.string("name").orEmpty(),
            size = o.int("size") ?: 0,
            mimeType = o.string("mimeType").orEmpty()
        )
    }
}

/** An attachment a search found by its name. */
data class NoteFile(val name: String, val size: Int) {
    companion object {
        fun parse(o: JsonObject): NoteFile =
            NoteFile(name = o.string("name").orEmpty(), size = o.int("size") ?: 0)
    }
}

/**
 * One search result. `id` is the **message** id, not the chat's; `project` the other
 * project it's in, "" on this one's own search.
 */
data class NoteSearchHit(
    val id: String,
    val chatId: String,
    val chatTitle: String,
    val ts: Long,
    val snippet: String,
    val files: List<NoteFile> = emptyList(),
    val project: String = ""
) {
    companion object {
        fun parse(o: JsonObject): NoteSearchHit = NoteSearchHit(
            id = o.string("id").orEmpty(),
            chatId = o.string("chatId").orEmpty(),
            chatTitle = o.string("chatTitle").orEmpty(),
            ts = o.long("ts") ?: 0,
            snippet = o.string("snippet").orEmpty(),
            files = o.list("files", NoteFile::parse),
            project = o.string("project").orEmpty()
        )
    }
}
