package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.answerAgent
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.offersConversation
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.CARRY_ON
import cx.lpm.mobile.core.model.ConversationNotices
import cx.lpm.mobile.core.model.ProjectAgentRow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** What the store knows of the agents stopped on a problem, by terminal id. */
data class AgentProblemsState(
    val said: Map<String, Said> = emptyMap(),
    /** Terminals told to try again, until their agent has had time to take it. */
    val trying: Set<String> = emptySet(),
    /** Why the last try didn't reach the agent. */
    val errors: Map<String, String> = emptyMap()
) {
    /** What the problem that began at [since] failed with. */
    data class Said(val since: Long, val text: String)

    fun text(terminal: String, since: Long): String? =
        said[terminal]?.takeIf { it.since == since }?.text
}

/**
 * What agents stopped on a problem said went wrong (iOS `AgentProblemStore`): read off
 * the end of a stopped agent's conversation while its row is on screen, and answered
 * from there with another try, the desktop's AgentProblemReader.
 */
class AgentProblemStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(AgentProblemsState())
    val state: StateFlow<AgentProblemsState> = mutable.asStateFlow()

    private val sent = MacRequests<Answered>(ANSWER_TIMEOUT_MS)

    /** The problem each terminal's conversation was last read for, by when it began. */
    private val readFor = mutableMapOf<String, Long>()

    private data class Answered(val error: String?)

    /** The push store passes the Mac's answers on. */
    override fun wire(client: LpmClient) = Unit

    override fun reset() {
        readFor.clear()
        sent.failAll()
        mutable.value = AgentProblemsState()
    }

    override fun onConnectionReset() = sent.failAll()

    /** The Mac types a reply into an agent whose tab isn't on screen here. */
    val canTryAgain: Boolean
        get() = !session.isVisit &&
            session.client?.hostFeatures?.contains(LpmClient.ANSWER_AGENT_FEATURE) == true

    /**
     * Follows the stopped agent's conversation long enough to know why it stopped, once
     * for each problem.
     */
    suspend fun read(project: String, terminal: String, since: Long) {
        if (readFor[terminal] == since || !reads(project, terminal)) return
        val conversations = session.store<ConversationStore>()
        conversations.watch(terminal, project)
        try {
            withTimeoutOrNull(WRITES_WITHIN_MS) {
                conversations.state
                    .map { s ->
                        s.lists[terminal]?.let { ConversationNotices.failure(it.items) }
                    }
                    .distinctUntilChanged()
                    .collect { text -> note(terminal, since, text) }
            }
        } finally {
            conversations.unwatch(terminal)
        }
        readFor[terminal] = since
    }

    private fun reads(project: String, terminal: String): Boolean = session.offersConversation(
        session.store<TerminalsStore>().state.value,
        session.store<ProjectsStore>().state.value.project(project),
        terminal
    )

    private fun note(terminal: String, since: Long, text: String?) = mutable.update {
        it.copy(
            said = if (text == null) {
                it.said - terminal
            } else {
                it.said + (terminal to AgentProblemsState.Said(since, text))
            }
        )
    }

    /** Tells a stopped agent to pick up where it left off. */
    fun tryAgain(row: ProjectAgentRow, project: String, terminal: String) {
        val client = session.client ?: return
        if (!canTryAgain || terminal in state.value.trying) return
        mutable.update {
            it.copy(trying = it.trying + terminal, errors = it.errors - terminal)
        }
        val stopped = session.store<ProjectsStore>().state.value.project(project)
            ?.statusEntries?.firstOrNull { it.key == row.id }
        val answer = AgentAnswer(
            serverId = null,
            project = project,
            terminalId = terminal,
            key = row.id,
            ts = stopped?.timestamp ?: 0,
            action = AgentAnswerAction.Reply,
            text = CARRY_ON
        )
        session.scope.launch {
            val error = when (val reply = sent.ask { client.answerAgent(answer, it) }) {
                is MacAnswer.Reply -> reply.value.error
                is MacAnswer.None -> reply.why.message
            }
            if (error == null) delay(SETTLES_MS)
            mutable.update {
                it.copy(
                    trying = it.trying - terminal,
                    errors = if (error == null) it.errors else it.errors + (terminal to error)
                )
            }
        }
    }

    internal fun answered(reqId: String, error: String?) = sent.deliver(reqId, Answered(error))

    private companion object {
        const val ANSWER_TIMEOUT_MS = 15_000L

        /** The agent writes what went wrong a moment after it reports that it stopped. */
        const val WRITES_WITHIN_MS = 6_000L

        /** The agent takes the prompt, and its row moves on, well within this. */
        const val SETTLES_MS = 4_000L
    }
}
