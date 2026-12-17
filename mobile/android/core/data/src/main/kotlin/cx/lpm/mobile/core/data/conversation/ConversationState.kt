package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationMode
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationUpdate
import cx.lpm.mobile.core.model.ConversationUsage
import cx.lpm.mobile.core.model.OpenAgent

/** One terminal's conversation as the phone has it. */
data class ConversationList(
    val items: List<ConversationItem> = emptyList(),
    /** There are entries before the first one. */
    val more: Boolean = false,
    /** The Mac has sent it at least once. */
    val loaded: Boolean = false,
    val error: String? = null,
    val loadingEarlier: Boolean = false,
    /** Prompts sent from here the transcript doesn't have yet, oldest first. */
    val sending: List<PendingPrompt> = emptyList(),
    /** How full the agent's context window is, as the last frame that said put it. */
    val usage: ConversationUsage? = null,
    /** What holds the agent up, as the newest frame put it. */
    val held: ConversationHeld? = null,
    /** The mode the agent is in, as the newest frame put it. */
    val mode: ConversationMode? = null,
    /** The messages pinned; null where the Mac can't keep them. */
    val pins: List<ConversationPin>? = null
) {
    /** The list once the Mac's [update] is in it. */
    fun with(update: ConversationUpdate): ConversationList = when {
        update.error != null -> copy(error = update.error)
        update.reset -> reset(update).arrived(update)
        else -> apply(update.items).arrived(update)
    }

    /** A frame without a reading of the context, or without pins, keeps the last one. */
    private fun arrived(update: ConversationUpdate): ConversationList = copy(
        error = null,
        loaded = true,
        usage = update.usage ?: usage,
        held = update.held,
        mode = update.mode,
        pins = update.pins ?: pins
    )

    /**
     * A whole list. What was scrolled back to stays when the list goes on from it;
     * anything else is another conversation.
     */
    private fun reset(update: ConversationUpdate): ConversationList {
        val known = items.mapTo(HashSet()) { it.id }
        val first = update.items.firstOrNull()?.id
        val head = items.indexOfFirst { it.id == first }
        // A list sent again, as on a reconnect, still lacks what's queued: only the
        // prompts it brings say what got there.
        val arrived = update.items.filter { it.id !in known }
            .mapNotNull { it.prompt?.trim() }
            .toMutableList()
        val waiting = sending.filterNot { arrived.remove(it.text) }
        return if (head > 0) {
            copy(items = items.take(head) + update.items, sending = waiting)
        } else {
            copy(items = update.items, more = update.more, sending = waiting)
        }
    }

    /** Entries that changed, and new ones. */
    private fun apply(changed: List<ConversationItem>): ConversationList {
        val next = items.toMutableList()
        var waiting = sending
        for (item in changed) {
            val at = next.indexOfLast { it.id == item.id }
            if (at >= 0) {
                next[at] = item
            } else {
                next += item
                // A prompt the agent wrote down is the oldest still on its way.
                if (item.isPrompt && waiting.isNotEmpty()) {
                    val settled = waiting.indexOfFirst { !it.failed }.coerceAtLeast(0)
                    waiting = waiting.filterIndexed { at, _ -> at != settled }
                }
            }
        }
        return copy(items = next, sending = waiting)
    }
}

/**
 * A prompt on its way to the agent. [queued]: sent while the agent was busy with a turn,
 * so it takes it when it gets to it. [failed]: it never showed up in the conversation, so
 * it didn't reach the agent.
 */
data class PendingPrompt(
    val id: String,
    val text: String,
    val queued: Boolean = false,
    val failed: Boolean = false,
    /** Sent without scrolling: the reader stays where they are. */
    val stay: Boolean = false
) {
    /** A "!" command, which the conversation holds only once it has run. */
    val shell: Boolean get() = text.startsWith("!")
}

/** What a tool call's opened line shows. */
sealed interface ConversationDetail {
    data object Loading : ConversationDetail
    data class Parts(val parts: List<ConversationPart>) : ConversationDetail
    data class Failed(val error: String) : ConversationDetail
}

/**
 * An image attached to a prompt, as the phone has it: its bytes once loaded, which
 * the screen decodes.
 */
sealed interface ConversationImage {
    data object Loading : ConversationImage

    class Loaded(val data: ByteArray) : ConversationImage

    data class Failed(val error: String) : ConversationImage
}

data class ConversationState(
    val lists: Map<String, ConversationList> = emptyMap(),
    /** Opened tool calls, by [ConversationStore.detailKey]. */
    val details: Map<String, ConversationDetail> = emptyMap(),
    /**
     * What each call last showed, by terminal and entry: kept on screen while what it has
     * once it moves on is read.
     */
    val held: Map<String, ConversationDetail.Parts> = emptyMap(),
    /** Prompts' attached images by [ConversationStore.imageKey], fetched as they show. */
    val images: Map<String, ConversationImage> = emptyMap(),
    /**
     * The agent whose own chat shows over each tab's, by terminal, kept current by the
     * tab's chat, which knows whether it's still at work.
     */
    val openAgents: Map<String, OpenAgent> = emptyMap(),
    /** The tabs whose list of agents is folded to one line. */
    val foldedTrays: Set<String> = emptySet()
)
