package cx.lpm.mobile.core.data.push

import java.time.Duration
import java.time.LocalTime
import java.time.ZonedDateTime

/**
 * "Remind me later" on an agent waiting on you: when the reminder comes back,
 * offered as notification buttons and in the question card's menu.
 */
enum class RemindLater(val wire: String) {
    Hour("hour"),
    Tonight("tonight");

    /** Tonight is 8 PM while that's at least an hour away; later in the day it's three hours on. */
    fun at(now: ZonedDateTime): ZonedDateTime = when (this) {
        Hour -> now.plusHours(1)

        Tonight -> {
            val evening = now.with(EVENING)
            if (Duration.between(now, evening) >= Duration.ofHours(1)) evening else now.plusHours(3)
        }
    }

    companion object {
        private val EVENING = LocalTime.of(20, 0)
        private const val PREFIX = "lpm.remind|"

        fun of(wire: String?): RemindLater? = entries.firstOrNull { it.wire == wire }

        /** One reminder per wait: setting another replaces it. */
        fun id(serverId: String?, project: String, statusKey: String): String =
            "$PREFIX${serverId.orEmpty()}|$project|$statusKey"
    }
}

/** A reminder waiting to come back, and the report it was set for. */
data class PendingReminder(
    val id: String,
    val project: String,
    val statusKey: String,
    val status: String,
    val ts: Long?,
    val serverId: String?,
    val at: Long
)

/** What a project's status entry said when the app last heard: the state and its report's time. */
data class LiveStatus(val value: String, val ts: Long)

object PendingReminders {
    /**
     * Reminders about a wait that's over: the project's statuses no longer hold the
     * report it was set for. Only reminders from [activeServerId], the Mac whose
     * statuses these are, or with no Mac named, and only for the projects in [live].
     */
    fun stale(
        pending: List<PendingReminder>,
        live: Map<String, Map<String, LiveStatus>>,
        activeServerId: String?
    ): List<String> = pending.mapNotNull { reminder ->
        val entries = live[reminder.project] ?: return@mapNotNull null
        if (reminder.serverId != null && reminder.serverId != activeServerId) return@mapNotNull null
        val entry = entries[reminder.statusKey] ?: return@mapNotNull reminder.id
        when {
            reminder.status.isNotEmpty() && entry.value != reminder.status -> reminder.id
            reminder.ts != null && reminder.ts > 0 && entry.ts != reminder.ts -> reminder.id
            else -> null
        }
    }

    /** The reminders a withdrawal push names, set for the Mac it came from. */
    fun cleared(pending: List<PendingReminder>, clear: PushClear): List<String> = pending.filter {
        StatusIdentity(it.project, it.statusKey) in clear.entries &&
            serverIdsMatch(it.serverId, clear.serverId)
    }.map { it.id }
}
