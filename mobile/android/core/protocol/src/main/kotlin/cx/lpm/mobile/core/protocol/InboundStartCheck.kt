package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.StartItem
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import kotlinx.serialization.json.JsonObject

/** What a start would miss, null when there's no telling. */
data class StartCheckReply(
    val project: String,
    val profile: String,
    val items: List<StartItem>?,
    /** The one service it was asked about; empty for the project. */
    val service: String = ""
) : Inbound

/** After one was sorted out; [open] is a file it made, to fill in. */
data class StartFixReply(
    val project: String,
    val profile: String,
    val items: List<StartItem>?,
    val open: String?,
    val error: String?
) : Inbound

internal val startCheckParsers = parsers {
    put("startCheck") { o ->
        StartCheckReply(o.str("project"), o.str("profile"), o.startItems(), o.str("service"))
    }
    put("startFix") { o ->
        StartFixReply(
            project = o.str("project"),
            profile = o.str("profile"),
            items = o.startItems(),
            open = o.string("open"),
            error = o.failure("The Mac couldn't do that.")
        )
    }
}

private fun JsonObject.startItems(): List<StartItem>? =
    objects("items")?.mapNotNull(StartItem::parse)
