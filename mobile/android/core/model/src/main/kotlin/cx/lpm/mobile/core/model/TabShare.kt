package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** How someone joined a shared tab (iOS `ShareVia`). */
enum class ShareVia(val wire: String) {
    Lpm("lpm"),
    Browser("browser");

    /** What "From …" says, as the desktop's share list names it. */
    val label: String get() = if (this == Browser) "a browser" else "lpm"

    companion object {
        fun parse(wire: String?): ShareVia = entries.firstOrNull { it.wire == wire } ?: Lpm
    }
}

/** Someone let into a shared tab (iOS `ShareGuest`). */
data class ShareGuest(
    val id: String,
    val name: String,
    val connected: Boolean,
    val canType: Boolean,
    val via: ShareVia,
    /** Asked to type, and nobody has answered yet. */
    val asked: Boolean
) {
    /** What they're doing in the tab now. */
    val status: String
        get() = when {
            !connected -> "Away"
            canType -> "Can type"
            else -> "Watching"
        }

    companion object {
        fun parse(o: JsonObject): ShareGuest? {
            val id = o.string("id")?.ifEmpty { null } ?: return null
            return ShareGuest(
                id = id,
                name = o.string("name") ?: "Someone",
                connected = o.bool("connected") ?: false,
                canType = o.bool("canType") ?: false,
                via = ShareVia.parse(o.string("via")),
                asked = o.bool("asked") ?: false
            )
        }
    }
}

/** Someone asking to join a shared tab (iOS `ShareWaiting`). */
data class ShareWaiting(
    val id: String,
    val name: String,
    /** Four emoji the person asking sees too; empty from an older Mac. */
    val code: String,
    val via: ShareVia
) {
    companion object {
        fun parse(o: JsonObject): ShareWaiting? {
            val id = o.string("id")?.ifEmpty { null } ?: return null
            return ShareWaiting(
                id = id,
                name = o.string("name") ?: "Someone",
                code = o.string("code").orEmpty(),
                via = ShareVia.parse(o.string("via"))
            )
        }
    }
}

/**
 * One tab the Mac shares with other people (PROTOCOL.md, Sharing a tab with someone):
 * the same share the desktop shows on the tab (iOS `TabShare`).
 */
data class TabShare(
    val id: String,
    val terminalId: String,
    /** The project the tab is in, by its id; empty from an older Mac. */
    val project: String,
    val label: String,
    /** What people let in from now on may do. */
    val canType: Boolean,
    /** What the person is sent: lpm.cx's join page. */
    val link: String,
    /** A shorter link for the QR code, while a browser can open the share. */
    val qrLink: String?,
    /** The link also opens in a browser, with nothing to install. */
    val browser: Boolean,
    val guests: List<ShareGuest>,
    val waiting: List<ShareWaiting>
) {
    val anyoneTypes: Boolean get() = guests.any { it.canType }
    val watching: Int get() = guests.count { it.connected }

    /** The link short enough to read, its end kept so two can be told apart. */
    val shortLink: String
        get() {
            val bare = link.replace(Regex("^https?://"), "")
            val parts = bare.split("#", limit = 2)
            if (parts.size != 2) return bare
            return "${parts[0]}#…${parts[1].takeLast(4)}"
        }

    /** What the link's line under it says, as on the desktop. */
    fun hint(copied: Boolean): String = when {
        copied && browser -> "On your clipboard. It opens in lpm, or in any browser."
        copied -> "On your clipboard. It opens in lpm on their computer."
        browser -> "Opens in lpm, or in any browser with nothing to install."
        else -> "Opens in lpm on their computer."
    }

    companion object {
        fun parse(o: JsonObject): TabShare? {
            val id = o.string("id")?.ifEmpty { null } ?: return null
            val terminalId = o.string("terminalId")?.ifEmpty { null } ?: return null
            return TabShare(
                id = id,
                terminalId = terminalId,
                project = o.string("project").orEmpty(),
                label = o.string("label").orEmpty(),
                canType = o.bool("canType") ?: false,
                link = o.string("link").orEmpty(),
                qrLink = o.string("qrLink")?.ifEmpty { null },
                browser = o.bool("browser") ?: false,
                guests = o.objects("guests").orEmpty().mapNotNull(ShareGuest::parse),
                waiting = o.objects("waiting").orEmpty().mapNotNull(ShareWaiting::parse)
            )
        }

        fun list(element: JsonElement?): List<TabShare> =
            element.asObjects().orEmpty().mapNotNull(::parse)
    }
}

/** Someone at a shared tab's door: asking to join, or asking to type (iOS `ShareKnock`). */
sealed interface ShareKnock {
    val id: String
    val share: TabShare

    data class Join(override val share: TabShare, val waiting: ShareWaiting) : ShareKnock {
        override val id: String get() = waiting.id
    }

    data class Ask(override val share: TabShare, val guest: ShareGuest) : ShareKnock {
        override val id: String get() = "ask:${guest.id}"
    }
}
