package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.put

/** Sharing a tab with someone: the shares, sharing one, and the changes to one. */
sealed interface WireTabShare {
    fun tabShares(): String = frame("tabShares")

    fun shareTab(project: String, id: String, label: String): String = frame("shareTab") {
        put("project", project)
        put("id", id)
        put("label", label)
    }

    /** One change to a share: [op] and what it needs (PROTOCOL.md `shareEdit`). */
    fun shareEdit(share: String, op: String, fields: JsonObjectBuilder.() -> Unit = {}): String =
        frame("shareEdit") {
            put("share", share)
            put("op", op)
            fields()
        }
}
