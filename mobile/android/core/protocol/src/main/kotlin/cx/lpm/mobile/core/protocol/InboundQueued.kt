package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.core.model.RefusedPrompt
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string

/**
 * Every tab's queued prompts, as a reply to any queue request or a push; a prompt
 * the Mac wouldn't queue comes back to go in its tab's input. `reqId` answers a kept
 * prompt.
 */
data class QueuedList(
    val rev: Int,
    val items: List<QueuedPrompt>,
    val refused: RefusedPrompt?,
    val reqId: String? = null
) : Inbound

internal val queuedParsers = parsers {
    put("queued") { o ->
        QueuedList(
            rev = o.int("rev") ?: 0,
            items = o.objects("items").orEmpty().mapNotNull(QueuedPrompt::parse),
            refused = if (o.bool("ok") == false) {
                RefusedPrompt(
                    terminal = o.string("terminalId").orEmpty(),
                    text = o.string("text").orEmpty(),
                    error = o.string("error") ?: "The Mac couldn't queue it."
                )
            } else {
                null
            },
            reqId = o.string("reqId")
        )
    }
}
