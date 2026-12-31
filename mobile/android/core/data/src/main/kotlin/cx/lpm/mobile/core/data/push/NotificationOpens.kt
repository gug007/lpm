package cx.lpm.mobile.core.data.push

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Where a tapped notification leads (iOS `NotificationOpenTarget`). */
data class NotificationOpenTarget(
    val serverId: String?,
    val project: String,
    val kind: Kind,
    val itemId: String?,
    /** What the notification about a full disk said, for a Mac that can say no more. */
    val diskNotice: DiskNotice? = null
) {
    enum class Kind {
        Project,
        Terminal,
        Automation,
        Recap,
        Changes,
        Usage,
        KeepAwake,
        Disk,
        NewTab,
        Generate,
        SignIn,

        /** Someone asking to join a shared tab, or to type in one: their card shows itself. */
        Share,

        /** Siri's or a Quick Settings tile's Talk: its sheet, on the projects list. */
        Talk
    }

    companion object {
        const val PROJECT = "project"
        const val TARGET = "target"
        const val TERMINAL_ID = "terminalId"
        const val AUTOMATION_ID = "automationId"
        const val SERVER_ID = "serverId"

        /** A finished turn's Review Changes button: the project's review screen. */
        const val CHANGES = "changes"

        /** The app icon's New Tab: the project with its New Tab sheet open. */
        const val NEW_TAB = "newTab"

        /** A Quick Settings tile's Talk: the Talk sheet over the projects list. */
        const val TALK = "talk"

        /**
         * Reads the extras a posted notification carries; null without a project,
         * except for the weekly recap, Usage and Keep awake, which belong to the Mac as a
         * whole.
         */
        fun from(extra: (String) -> String?): NotificationOpenTarget? {
            val serverId = extra(SERVER_ID)?.takeIf { it.isNotEmpty() }
            val whole = when (extra(TARGET)) {
                PushRecap.TARGET -> Kind.Recap
                PushMacNotice.USAGE -> Kind.Usage
                PushMacNotice.KEEP_AWAKE -> Kind.KeepAwake
                DiskNotice.TARGET -> Kind.Disk
                PushMacNotice.GENERATE -> Kind.Generate
                PushMacNotice.SIGNIN -> Kind.SignIn
                PushMacNotice.SHARE -> Kind.Share
                TALK -> Kind.Talk
                else -> null
            }
            if (whole != null) {
                return NotificationOpenTarget(
                    serverId = serverId,
                    project = "",
                    kind = whole,
                    itemId = null,
                    diskNotice = extra(DiskNotice.TITLE)?.takeIf { whole == Kind.Disk }
                        ?.let { DiskNotice(it, extra(DiskNotice.BODY).orEmpty()) }
                )
            }
            val project = extra(PROJECT)?.takeIf { it.isNotEmpty() } ?: return null
            val screen = when (extra(TARGET)) {
                CHANGES -> Kind.Changes
                NEW_TAB -> Kind.NewTab
                else -> null
            }
            if (screen != null) {
                return NotificationOpenTarget(
                    serverId = serverId,
                    project = project,
                    kind = screen,
                    itemId = null
                )
            }
            val itemId = when (extra(TARGET)) {
                "terminal" -> extra(TERMINAL_ID)
                "automation" -> extra(AUTOMATION_ID)
                else -> null
            }?.takeIf { it.isNotEmpty() }
            val kind = when {
                itemId == null -> Kind.Project
                extra(TARGET) == "terminal" -> Kind.Terminal
                else -> Kind.Automation
            }
            return NotificationOpenTarget(
                serverId = serverId,
                project = project,
                kind = kind,
                itemId = itemId
            )
        }
    }
}

/**
 * The tapped notification the app still has to open (iOS
 * `AppModel.pendingNotificationTarget`): set by the activity, consumed by the root
 * screen once the right Mac and its projects are loaded.
 */
@Singleton
class NotificationOpens @Inject constructor() {
    private val mutablePending = MutableStateFlow<NotificationOpenTarget?>(null)
    val pending: StateFlow<NotificationOpenTarget?> = mutablePending.asStateFlow()

    fun open(target: NotificationOpenTarget) {
        mutablePending.value = target
    }

    /** Drops `target` if it's still the pending one, or whatever is pending. */
    fun clear(target: NotificationOpenTarget? = null) {
        if (target == null || mutablePending.value == target) mutablePending.value = null
    }
}
