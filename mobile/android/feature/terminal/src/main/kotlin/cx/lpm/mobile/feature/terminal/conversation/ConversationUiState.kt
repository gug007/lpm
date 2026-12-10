package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTodo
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
    /**
     * The agent's status as of the entries (`ConversationPace`), for the rows: a call
     * without its result is going on now.
     */
    val paced: Boolean = agent?.state == AgentState.Working || agent?.state == AgentState.NeedsYou,
    /** The question a waiting agent asks, once the Mac has read one. */
    val ask: AgentAsk? = null,
    /**
     * What the agent asks before it starts, in a chat with nothing in it yet or under one
     * while nothing has reported on the terminal.
     */
    val start: AgentAsk? = null,
    /** How the screen ends while the agent waits on something the Mac can't read as a choice. */
    val screen: List<String> = emptyList(),
    /** The newest entry is a prompt the agent's status hasn't caught up with ([ConversationPromptAhead]). */
    val ahead: Boolean = false,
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
                sending.any { !it.queued && !it.failed } ||
                    (
                        loaded && sending.all { it.failed } && (working || ahead) &&
                            (items.lastOrNull()?.startsTurn ?: true)
                        )
                )

    val isEmpty: Boolean get() = rows.isEmpty() && sending.isEmpty()

    /**
     * What the agent asks before it starts is read off its screen: in place of an empty
     * chat while the agent is neither at work nor waiting, or under one nothing has
     * reported on yet, as when a tab moved to another account asks whether to copy over
     * its session.
     */
    val readsStart: Boolean
        get() = loaded && error == null && sending.isEmpty() &&
            if (items.isEmpty()) !live else agent == null || agent.state == AgentState.Idle
}
