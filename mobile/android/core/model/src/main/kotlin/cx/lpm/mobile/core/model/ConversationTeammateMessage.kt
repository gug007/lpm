package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One message from another Claude session on the agent's team (PROTOCOL.md, An agent's
 * conversation): who sent it, how its turn went, and what it wrote. [text] is Markdown:
 * what it wrote, the report it finished with, or why it stopped.
 */
data class ConversationTeammateMessage(
    val from: String,
    val color: String = "",
    val summary: String = "",
    val state: State = State.Message,
    val text: String = ""
) {
    enum class State {
        /** Something it wrote. */
        Message,

        /** Its turn is over, and it reports how it went. */
        Finished,

        /** It stopped on an error. */
        Failed,

        /** Its turn is over, with nothing to say. */
        Idle
    }

    val name: String get() = from.ifEmpty { "Teammate" }

    /** Its own color's name, blue for one the desktop has no accent for. */
    val tint: String get() = if (color in accents) color else "blue"

    companion object {
        /** The colors Claude gives teammates, each a desktop accent. */
        private val accents =
            setOf("blue", "green", "yellow", "purple", "orange", "cyan", "pink", "red")

        fun parse(o: JsonObject): ConversationTeammateMessage = ConversationTeammateMessage(
            from = o.string("from").orEmpty(),
            color = o.string("color").orEmpty(),
            summary = o.string("summary").orEmpty(),
            state = State.entries.firstOrNull { it.name.lowercase() == o.string("state") }
                ?: State.Message,
            text = o.string("text").orEmpty()
        )
    }
}
