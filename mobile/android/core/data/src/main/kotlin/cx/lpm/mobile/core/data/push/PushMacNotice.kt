package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import kotlinx.serialization.json.JsonObject

/**
 * A notification in the Mac's own words: a limit reminder that fired, which opens that
 * Mac's Usage screen, Keep awake about to let go, a mail account that stopped listening or
 * the disk cleaned up, which open that Mac's connection page, its disk getting full, which
 * opens the card that frees space there, CI on a commit
 * pushed from it, which opens [project], an agent's `lpm generate` waiting for a yes,
 * `lpm signin` waiting on the person or someone at a shared tab's door, which opens the app
 * on that Mac, where the request shows itself, a tab sent with the Mac's Open on <phone>,
 * which opens [terminalId], or the command or action it was asked to tell the end of, which
 * opens [terminalId] or [project].
 */
data class PushMacNotice(
    val serverId: String?,
    val target: String,
    val title: String,
    val body: String,
    val key: String,
    val project: String? = null,
    val terminalId: String? = null,
    /** With [DISK_KEY]: the disk is low, rather than cleaned up. */
    val low: Boolean = false
) {
    /** The card a tap opens in place of the Mac's own page. */
    val disk: DiskNotice? get() = DiskNotice.of(key, low, title, body)

    companion object {
        const val USAGE = "usage"
        const val KEEP_AWAKE = "keepAwake"
        const val CI = "ci"
        const val GENERATE = "generate"
        const val SIGNIN = "signin"
        const val SHARE = "share"
        const val OPEN_TAB = "openTab"
        const val TELL_WHEN = "tellWhen"

        /** The [key] of news about the disk, which comes with [KEEP_AWAKE]. */
        const val DISK_KEY = "disk"

        private val TARGETS =
            setOf(USAGE, KEEP_AWAKE, CI, GENERATE, SIGNIN, SHARE, OPEN_TAB, TELL_WHEN)
        private val OF_PROJECT = setOf(CI, OPEN_TAB, TELL_WHEN)
        private val OF_TERMINAL = setOf(OPEN_TAB, TELL_WHEN)

        fun parse(o: JsonObject): PushMacNotice? {
            val target = o.string("target")?.takeIf { it in TARGETS }
                ?: return null
            val title = o.string("title").orEmpty()
            val project = o.string("project")?.takeIf { it.isNotEmpty() }
            val terminalId = o.string("terminalId")?.takeIf { it.isNotEmpty() }
            if (title.isEmpty() || (target in OF_PROJECT && project == null)) return null
            if (target == OPEN_TAB && terminalId == null) return null
            return PushMacNotice(
                serverId = o.string("serverId")?.takeIf { it.isNotEmpty() },
                target = target,
                title = title,
                body = o.string("body").orEmpty(),
                key = o.string("key").orEmpty(),
                project = project,
                terminalId = terminalId.takeIf { target in OF_TERMINAL },
                low = o.bool("low") ?: false
            )
        }
    }
}
