package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk

@Immutable
data class ConversationUiState(
    val items: List<ConversationItem> = emptyList(),
    val rows: List<ConversationRow> = emptyList(),
    /** There are entries before the first one. */
    val more: Boolean = false,
    val loadingEarlier: Boolean = false,
    /** The Mac has sent the conversation at least once. */
    val loaded: Boolean = false,
    val error: String? = null,
    val sending: List<PendingPrompt> = emptyList(),
    /** Opened tool calls, by the store's key for them. */
    val details: Map<String, ConversationDetail> = emptyMap(),
    /** What each call last showed, while what it has now is read. */
    val held: Map<String, ConversationDetail.Parts> = emptyMap(),
    /** Prompts' attached images, by the store's key for them. */
    val images: Map<String, ConversationImage> = emptyMap(),
    /** The Mac sends prompts' images, so they show rather than a count. */
    val showsImages: Boolean = false,
    /** The files the steps touched, for the names answers give them. */
    val links: ConversationFileLinks = ConversationFileLinks(emptyList()),
    /**
     * The row holding the first entry that came in since the reader last looked: a
     * divider goes above it, and the screen opens there.
     */
    val newRow: String? = null,
    /** That entry, which another view of the chat can draw in a row of its own. */
    val newEntry: String? = newRow,
    /** The reply the session ends on, whose line offers Mark as Read; null without one. */
    val reply: String? = null,
    /** What the session says of its finished agent. */
    val readMark: SessionReadMark? = null,
    /** The to-do list the turn going on last left, pinned under the list. */
    val plan: List<ConversationTodo>? = null,
    /** How long each stopped turn ran, in seconds, by its notice. */
    val stopped: Map<String, Int> = emptyMap(),
    /** The newest compacted notice, which ends in how much of the context window is left now. */
    val compacted: String? = null,
    /** The edit whose diff shows under its line: the newest in the turn the agent is on. */
    val preview: String? = null,
    /** The tab's agent, when it's up to something. */
    val agent: ProjectAgentRow? = null,
    /** The tab's project as the projects list names it: a copy by its own label. */
    val projectLabel: String = "",
    /**
     * The agent's status as of the entries (`ConversationPace`), for the rows: a call
     * without its result is going on now.
     */
    val paced: Boolean = agent?.state == AgentState.Working || agent?.state == AgentState.NeedsYou,
    /** The prompt of the turn going on now. */
    val liveTurn: String? = null,
    /** The question a waiting agent asks, once the Mac has read one. */
    val ask: AgentAsk? = null,
    /**
     * What the agent asks with no report that it waits, such as before it starts
     * ([readsStart]).
     */
    val start: AgentAsk? = null,
    /** How the screen ends while the agent waits on something the Mac can't read as a choice. */
    val screen: List<String> = emptyList(),
    /** What holds the agent up now, when its screen says. */
    val heldUp: ConversationHeld? = null,
    /** The newest entry is a prompt the agent's status hasn't caught up with ([ConversationPromptAhead]). */
    val ahead: Boolean = false,
    /** The messages pinned; null where the Mac can't keep them. */
    val pins: List<ConversationPin>? = null,
    /** The pins in the conversation's order, with the row each is in. */
    val placed: List<PlacedPin> = emptyList(),
    /** The videos made of its answers; null where the Mac makes none, and why when it says. */
    val videos: List<AnswerVideo>? = null,
    val videosOff: String? = null,
    /** The videos the agent itself makes. */
    val agentVideos: List<AgentVideo> = emptyList(),
    val connected: Boolean = true
) {
    val working: Boolean get() = agent?.state == AgentState.Working

    /** The agent is still at it, by its status now; the rows go by [paced]. */
    val live: Boolean get() = working || agent?.state == AgentState.NeedsYou

    /** Waiting on the reader, unless a prompt that answers it is already in. */
    val needsYou: Boolean get() = agent?.state == AgentState.NeedsYou && !ahead

    /**
     * Grey lines where the answer will land, from the moment a prompt goes in until the
     * agent writes something back.
     */
    val awaiting: Boolean
        get() = agent?.pause == null &&
            (
                sending.any { !it.queued && it.onItsWay } ||
                    (
                        loaded && sending.none { it.onItsWay } && (working || ahead) &&
                            (items.lastOrNull()?.startsTurn ?: true)
                        )
                )

    /** The grey lines show until the working line does, which tells of the same wait. */
    val awaitingShown: Boolean get() = awaiting && !working

    /** Mark as Read on a line of its own, under a session that ended without a reply. */
    val marksReadAlone: Boolean
        get() = readMark != null && reply == null && !paced && !ahead && items.isNotEmpty() &&
            sending.isEmpty()

    val isEmpty: Boolean get() = rows.isEmpty() && sending.isEmpty()

    /**
     * What the agent asks that no report says it waits on, such as before it starts, is
     * read off its screen while it is neither at work nor waiting.
     */
    val readsStart: Boolean
        get() = loaded && error == null && sending.isEmpty() && !live
}
