package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationNoticeKind

// Telling which prompts sent from here the agent has taken, as the desktop does (pending.ts).

/** How far behind the phone's clock the Mac's may be. */
private const val CLOCK_SKEW_MS = 60_000L

/**
 * Where a chat was when its prompts were last settled, kept while what came in between that
 * and the list isn't read yet: a prompt can have landed there.
 */
data class ConversationGap(val newest: String?, val known: Set<String>, val loaded: Boolean) {
    internal constructor(list: ConversationList) : this(
        list.items.newestSettled(),
        list.items.mapTo(HashSet()) { it.id },
        list.loaded
    )
}

/**
 * The newest entry that stays where it is: a compaction at the end moves after the next
 * prompt once that comes.
 */
internal fun List<ConversationItem>.newestSettled(): String? = lastOrNull {
    (it.kind as? ConversationItem.Kind.Notice)?.notice != ConversationNoticeKind.Compacted
}?.id

/**
 * The prompts to show as on their way: one the list has already doesn't wait for the rest to
 * be read.
 */
val ConversationList.stillSending: List<PendingPrompt>
    get() = if (gap == null) {
        sending
    } else {
        sending.settled(items.filterNot { it.id in gap.known }, inOrder = false)
    }

/**
 * Each prompt in [arrived] puts away the one that said its words, else, when what came before
 * them is known ([inOrder]), the oldest still on its way, as an agent takes them in order. One
 * that failed goes by its words alone, and only when none on its way has them: they're nowhere
 * else. None is an entry from before it was sent.
 */
internal fun List<PendingPrompt>.settled(
    arrived: List<ConversationItem>,
    inOrder: Boolean
): List<PendingPrompt> {
    if (isEmpty()) return this
    val left = toMutableList()
    val places = arrived.withIndex().associate { (at, item) -> item.id to at }
    arrived.forEachIndexed { at, item ->
        if (!item.isPrompt) return@forEachIndexed
        fun PendingPrompt.can() = (places[after] ?: -1) < at
        val match = left.firstOrNull { it.onItsWay && it.can() && item.says(it.text) }
            ?: left.firstOrNull { it.can() && item.says(it.text) }
            ?: if (inOrder) left.firstOrNull { it.onItsWay && it.can() } else null
        if (match != null) left.remove(match)
    }
    return left
}

/**
 * The same for the whole list, which goes on from [from], unless there are entries between
 * them to read. One sent again, as on a reconnect, still lacks what's queued: only the prompts
 * new in it say what got there.
 */
internal fun ConversationList.settledAfter(from: ConversationGap): ConversationList =
    if (sending.isEmpty() || !more || items.any(predatesSent(from))) {
        copy(sending = sending.settled(items, from), gap = null)
    } else {
        copy(gap = from)
    }

/**
 * The same once [earlier] was read, the entries from before [first]; null when the list no
 * longer goes on from there.
 */
internal fun ConversationList.settledReading(
    earlier: List<ConversationItem>,
    first: String
): ConversationList? {
    val from = gap ?: return this
    val at = items.indexOfFirst { it.id == first }
    if (at < 0) return null
    val since = earlier.indexOfLast(predatesSent(from)).coerceAtLeast(0)
    return copy(sending = sending.settled(earlier.drop(since) + items.drop(at), from), gap = null)
}

/** Tells the entries from before what was sent from here, or that it was settled by. */
internal fun ConversationList.predatesSent(from: ConversationGap): (ConversationItem) -> Boolean {
    val oldest = sending.firstOrNull()
    val sent = (oldest?.at ?: 0) - CLOCK_SKEW_MS
    return { item ->
        item.id == from.newest || item.id == oldest?.after || item.at?.let { it < sent } == true
    }
}

private fun List<PendingPrompt>.settled(
    list: List<ConversationItem>,
    from: ConversationGap
): List<PendingPrompt> {
    val oldest = firstOrNull()?.after
    val at = list.indexOfLast { it.id == from.newest || it.id == oldest }
    return settled(
        list.drop(at + 1).filterNot { it.id in from.known },
        inOrder = at >= 0 || (from.loaded && from.newest == null)
    )
}
