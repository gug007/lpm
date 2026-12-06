package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** Where a prompt lpm typed in came from (PROTOCOL.md, An agent's conversation). */
data class PromptOrigin(
    val via: Via,
    /** The automation's name, or which Send later: "done", "limit" or "at". */
    val name: String? = null
) {
    enum class Via(val wire: String) {
        Phone("phone"),
        Automation("automation"),
        Later("later"),
        Dictated("dictated"),
        Claude("claude")
    }

    /** What its mark says, as on the desktop. */
    val label: String
        get() = when (via) {
            Via.Phone -> "lpm Link"

            Via.Automation -> name?.let { "Automation · $it" } ?: "Automation"

            Via.Dictated -> "Dictated"

            Via.Claude -> "From Claude"

            Via.Later -> when (name) {
                "done" -> "Sent when done"
                "limit" -> "Sent after the limit reset"
                else -> "Sent later"
            }
        }

    companion object {
        fun parse(o: JsonObject?): PromptOrigin? {
            val wire = o?.string("via") ?: return null
            val via = Via.entries.firstOrNull { it.wire == wire } ?: return null
            return PromptOrigin(via, o.string("name")?.takeIf { it.isNotEmpty() })
        }
    }
}
