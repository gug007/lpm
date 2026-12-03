package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A prompt sent to a tab while its agent was at work, held on the Mac until the
 * agent is done (iOS `QueuedPrompt`): Send later's "done" kind.
 */
data class QueuedPrompt(
    val id: String,
    val project: String,
    val tabKey: String,
    val text: String,
    val at: Long
) {
    companion object {
        fun parse(o: JsonObject): QueuedPrompt? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            return QueuedPrompt(
                id = id,
                project = o.string("project").orEmpty(),
                tabKey = o.string("tabKey").orEmpty(),
                text = o.string("text").orEmpty(),
                at = o.numberLong("at") ?: 0
            )
        }
    }
}

/** A prompt the Mac wouldn't queue, to go back in its tab's input. */
data class RefusedPrompt(val terminal: String, val text: String, val error: String)
