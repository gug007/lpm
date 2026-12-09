package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/**
 * The last list the watch had from the phone, and when (iOS `WatchGlance`): the list a
 * launch out of the phone's reach opens on, and what the tile and complication show.
 * The phone also leaves one in the Data Layer whenever its list changes.
 */
@Serializable
data class WatchGlance(val items: List<WatchItem>, val updated: Long) {
    /** The prompts and questions an agent or automation can't go on without. */
    val blocking: Int get() = items.count { it.kind.blocks }

    /** When the tile and complication stop trusting the list and mark it as old. */
    val staleAt: Long get() = updated + FRESH_FOR_MS

    fun isStale(now: Long): Boolean = now >= staleAt

    companion object {
        /** How long the complication trusts a list before it marks it as old. */
        const val FRESH_FOR_MS = 15 * 60_000L

        /**
         * A list the phone confirmed is news for the tile and complication even unchanged
         * once a minute has passed: they stop showing an old list as old.
         */
        fun isNews(old: WatchGlance?, items: List<WatchItem>, now: Long): Boolean =
            old == null || old.items != items || now - old.updated > 60_000L
    }
}

/** How long an item has waited, short enough for the badge's row: "now", "9m", "3h", "2d". */
fun waitedText(date: Long, now: Long): String {
    val minutes = (now - date) / 60_000L
    return when {
        minutes < 1 -> "now"
        minutes < 60 -> "${minutes}m"
        minutes < 24 * 60 -> "${minutes / 60}h"
        else -> "${minutes / (24 * 60)}d"
    }
}
