package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One conversation `chatSearch` found the words in (iOS `ChatSearchChat`): its Resume
 * Session row, and where it says them.
 */
data class ChatSearchChat(val session: AgentSession, val found: List<ChatSearchPlace>) {
    val id: String get() = session.key

    companion object {
        fun parse(o: JsonObject): ChatSearchChat = ChatSearchChat(
            session = AgentSession.parse(o.obj("session") ?: JsonObject(emptyMap())),
            found = o.list("found", ChatSearchPlace::parse)
        )
    }
}

/** The words around one match, on one line. */
data class ChatSearchPlace(
    /** What was asked ("prompt") or what the agent answered ("reply"). */
    val saidBy: String,
    val before: String,
    val found: String,
    val after: String
) {
    companion object {
        fun parse(o: JsonObject): ChatSearchPlace = ChatSearchPlace(
            saidBy = o.string("saidBy") ?: "reply",
            before = o.string("before").orEmpty(),
            found = o.string("found").orEmpty(),
            after = o.string("after").orEmpty()
        )
    }
}

/** One `chatSearch` reply. `chats` is null on a failure. */
data class ChatSearchPage(
    val project: String,
    val query: String,
    val chats: List<ChatSearchChat>?,
    val searched: Int,
    val more: Boolean,
    val error: String?
) {
    companion object {
        fun parse(o: JsonObject): ChatSearchPage {
            val ok = o.bool("ok") ?: false
            return ChatSearchPage(
                project = o.string("project").orEmpty(),
                query = o.string("query").orEmpty(),
                chats = if (ok) o.list("chats", ChatSearchChat::parse) else null,
                searched = o.int("searched") ?: 0,
                more = o.bool("more") ?: false,
                error = if (ok) null else o.string("error") ?: "Couldn't search the conversations."
            )
        }
    }
}
