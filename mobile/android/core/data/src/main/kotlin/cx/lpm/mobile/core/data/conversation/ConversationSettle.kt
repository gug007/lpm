package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationNoticeKind

// Telling which prompts sent from here the agent has taken, as the desktop does (pending.ts).

/**
 * Each prompt in [arrived] puts away the one that said its words, else, when what came before
 * them is known ([inOrder]), the oldest still on its way, as an agent takes them in order. One
 * that failed goes by its words alone, and only when none on its way has them: they're nowhere
 * else.
 */
internal fun List<PendingPrompt>.settled(
    arrived: List<ConversationItem>,
    inOrder: Boolean
): List<PendingPrompt> {
    if (isEmpty()) return this
    val left = toMutableList()
    for (item in arrived) {
        if (!item.isPrompt) continue
        val waiting = left.indexOfFirst { it.onItsWay && item.says(it.text) }
        val same = if (waiting < 0) left.indexOfFirst { item.says(it.text) } else waiting
        val at = if (same < 0 && inOrder) left.indexOfFirst { it.onItsWay } else same
        if (at >= 0) left.removeAt(at)
    }
    return left
}

/**
 * The same for a whole [list], which takes the place of [before]. One sent again, as on a
 * reconnect, still lacks what's queued: only the prompts new in it say what got there.
 */
internal fun List<PendingPrompt>.settled(
    list: List<ConversationItem>,
    before: List<ConversationItem>,
    loaded: Boolean
): List<PendingPrompt> {
    if (isEmpty()) return this
    // A compaction at the end moves after the next prompt once that comes.
    val newest = before.lastOrNull {
        (it.kind as? ConversationItem.Kind.Notice)?.notice != ConversationNoticeKind.Compacted
    }
    val at = if (newest == null) -1 else list.indexOfFirst { it.id == newest.id }
    val known = before.mapTo(HashSet()) { it.id }
    return settled(
        list.drop(at + 1).filterNot { it.id in known },
        inOrder = at >= 0 || (loaded && newest == null)
    )
}
