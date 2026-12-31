package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationKept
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
    /** The entry the Mac keeps it current from. */
    val start: String? = null,
    /** Prompts sent from here the transcript doesn't have yet, oldest first. */
    val sending: List<PendingPrompt> = emptyList(),
    /** How full the agent's context window is, as the last frame that said put it. */
    val usage: ConversationUsage? = null,
    /** What holds the agent up, as the newest frame put it. */
    val held: ConversationHeld? = null,
    /** The mode the agent is in, as the newest frame put it. */
    val mode: ConversationMode? = null,
    /** The messages pinned; null where the Mac can't keep them. */
    val pins: List<ConversationPin>? = null,
    /** The videos made of its answers; null where the Mac makes none. */
    val videos: List<AnswerVideo>? = null,
    /** Why it makes none, when it says. */
    val videosOff: String? = null,
    /** The videos the agent itself makes. */
    val agentVideos: List<AgentVideo> = emptyList(),
    /** Set while what [sending] can have landed in isn't all read. */
    val gap: ConversationGap? = null
) {
    /** What it holds from before the entries the Mac keeps current. */
    val kept: ConversationKept? get() = ConversationKept.of(items, start)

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
        pins = update.pins ?: pins,
        videos = if (update.reset) update.videos else update.videos ?: videos,
        videosOff = if (update.reset) update.videosOff else videosOff,
        agentVideos = update.agentVideos ?: if (update.reset) emptyList() else agentVideos
    )

    /**
     * A whole list. What was scrolled back to stays when the list goes on from it;
     * anything else is another conversation.
     */
    private fun reset(update: ConversationUpdate): ConversationList {
        val first = update.items.firstOrNull()?.id
        val head = items.indexOfFirst { it.id == first }
        val whole = if (head > 0) {
            copy(items = items.take(head) + update.items, start = first)
        } else {
            copy(items = update.items, more = update.more, start = first)
        }
        return whole.settledAfter(gap ?: ConversationGap(this))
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
                if (gap == null) waiting = waiting.settled(listOf(item), inOrder = true)
            }
        }
        val grown = copy(items = next, sending = waiting)
        return if (gap == null) grown else grown.settledAfter(gap)
    }
}

/**
 * What kept a prompt out of the agent's terminal: a panel open in there in place of the
 * input box, which Esc closes or only steps back in, the shell of an agent that quit, or a
 * question, which would take it as its answer.
 */
enum class PromptHold {
    Closes,
    Stays,
    Quit,
    Asks;

    companion object {
        /** As the terminal's page says it. */
        fun of(held: String): PromptHold = when (held) {
            "close" -> Closes
            "quit" -> Quit
            "ask" -> Asks
            else -> Stays
        }
    }
}

/**
 * A prompt on its way to the agent. [queued]: sent while the agent was busy with a turn,
 * so it takes it when it gets to it. [failed]: it never showed up in the conversation, so
 * it didn't reach the agent. [inTerminal]: a command that never showed up, so only the
 * terminal tells what it did.
 */
data class PendingPrompt(
    val id: String,
    val text: String,
    val queued: Boolean = false,
    val failed: Boolean = false,
    val inTerminal: Boolean = false,
    /** What kept a [failed] prompt from being sent. */
    val heldBy: PromptHold? = null,
    /** Sent without scrolling: the reader stays where they are. */
    val stay: Boolean = false,
    /** All of it is typed into the terminal. */
    val delivered: Boolean = false,
    /** When it was sent, in epoch ms. */
    val at: Long = 0,
    /** The newest entry its chat had then: only what came after can be this. */
    val after: String? = null
) {
    /** A "!" command, which the conversation holds only once it has run. */
    val shell: Boolean get() = text.startsWith("!")

    /**
     * A "/" command. The conversation may never hold it: some only open a panel in the
     * terminal, and Codex writes none of them down.
     */
    val command: Boolean get() = COMMAND.containsMatchIn(text)

    val onItsWay: Boolean get() = !failed && !inTerminal

    /** It waits in the agent's queue for its next step. */
    val waits: Boolean get() = queued && onItsWay

    private companion object {
        val COMMAND = Regex("""^/[A-Za-z][^\s/]*(\s|$)""")
    }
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
