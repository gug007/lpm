package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/**
 * The last list the watch had from the phone, and when (iOS `WatchGlance`): the list a
 * launch out of the phone's reach opens on, and what the tile and complication show.
 * The phone also leaves one in the Data Layer whenever its list changes.
 */
@Serializable
data class WatchGlance(
    val items: List<WatchItem>,
    val updated: Long,
    /** The agents at work, for the list alone: the tile and complication show who needs you. */
    val working: WatchWorking? = null,
    /** The phone has no Mac to hear from, so an empty list says to connect one. */
    val noMac: Boolean = false
) {
    /** The prompts and questions an agent or automation can't go on without. */
    val blocking: Int get() = items.count { it.kind.blocks }

    /** Whether the phone lists [item] with another question by now. */
    fun asksAnother(item: WatchItem): Boolean = item.asked != null &&
        items.any { it.id == item.id && it.asked != null && it.asked != item.asked }

    /** Whether [button] still answers what [item] asked. */
    fun offers(item: WatchItem, button: WatchButton): Boolean = items.any { listed ->
        listed.id == item.id && listed.asked == item.asked &&
            listed.buttons.any { it.id == button.id }
    }

    /** When the tile and complication stop trusting the list and mark it as old. */
    val staleAt: Long get() = updated + FRESH_FOR_MS

    fun isStale(now: Long): Boolean = now >= staleAt

    companion object {
        /** How long the complication trusts a list before it marks it as old. */
        const val FRESH_FOR_MS = 15 * 60_000L

        /**
         * A list the phone confirmed is news for the tile and complication even unchanged
         * once a minute has passed: they stop showing an old list as old. That the phone
         * still knows of the same wait isn't.
         */
        fun isNews(old: WatchGlance?, new: WatchGlance): Boolean = old == null ||
            old.noMac != new.noMac ||
            old.items.undated() != new.items.undated() ||
            new.updated - old.updated > 60_000L

        private fun List<WatchItem>.undated() = map { it.copy(asOf = null) }
    }
}

/** How long an item has waited, short enough for the badge's row: "now", "9m", "3h", "2d". */
fun waitedText(date: Long, now: Long): String = WatchAge.text(date, now) ?: "now"
