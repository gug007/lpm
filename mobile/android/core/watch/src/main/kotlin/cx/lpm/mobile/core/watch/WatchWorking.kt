package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/**
 * The agents at work, as the phone last knew them (iOS `WatchWorking`). It hears of every
 * change while lpm Link is open and of fewer once it isn't, so each carries when it was
 * last known true, and one known too long ago isn't said at all.
 */
@Serializable
data class WatchWorking(
    /** The longest at it first. */
    val agents: List<WatchWorker>,
    val more: More? = null
) {
    /** At work too, which the Mac's last push counted without naming. */
    @Serializable
    data class More(val count: Int, val asOf: Long)

    val count: Int get() = agents.size + (more?.count ?: 0)

    /** When all of it was last true. */
    val asOf: Long? get() = (agents.map { it.asOf } + listOfNotNull(more?.asOf)).minOrNull()

    /** What still says something at `now`; null with nothing left. */
    fun at(now: Long): WatchWorking? {
        val left = WatchWorking(
            agents.filter { now - it.asOf < KEPT_FOR_MS },
            more?.takeIf { now - it.asOf < KEPT_FOR_MS }
        )
        return left.takeIf { it.count > 0 }
    }

    companion object {
        /** Older than this, an agent has more likely finished than not. */
        const val KEPT_FOR_MS = 2 * 60 * 60_000L
    }
}

@Serializable
data class WatchWorker(
    val id: String,
    /** The project, as the Mac's sidebar names it. */
    val project: String,
    /** The agent's tab ("Claude"). */
    val agent: String,
    /** When the turn began; null when it was never seen starting. */
    val since: Long? = null,
    val asOf: Long
) {
    /**
     * "<1m", "12m", "3h": how long it has worked, held at the last it was known to be
     * working once that's a while ago.
     */
    fun elapsed(now: Long): String? {
        since ?: return null
        val until = if (WatchAge.old(asOf, now) == null) now else asOf
        return WatchAge.text(since, until) ?: "<1m"
    }
}

/** How long ago, as the watch writes it (iOS `WatchAge`). */
object WatchAge {
    /** A state known this recently reads as now. */
    const val CURRENT_FOR_MS = 2 * 60_000L

    /** "9m", "3h", "2d"; null under a minute. */
    fun text(from: Long, to: Long): String? {
        val minutes = (to - from) / 60_000L
        return when {
            minutes < 1 -> null
            minutes < 60 -> "${minutes}m"
            minutes < 24 * 60 -> "${minutes / 60}h"
            else -> "${minutes / (24 * 60)}d"
        }
    }

    /** "12m", for a state last known that long ago; null for one that's current. */
    fun old(asOf: Long, now: Long): String? =
        if (now - asOf < CURRENT_FOR_MS) null else text(asOf, now)
}
