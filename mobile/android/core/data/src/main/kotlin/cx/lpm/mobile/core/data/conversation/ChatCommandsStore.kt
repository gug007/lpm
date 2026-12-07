package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.agentStatus
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.ChatCommand
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * /rewind and /status sent from a tab's composer for its chat to open, by terminal, and
 * the status reads waiting on the Mac (iOS `ChatCommands`).
 */
class ChatCommandsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow<Map<String, ChatCommand>>(emptyMap())
    val asked: StateFlow<Map<String, ChatCommand>> = mutable.asStateFlow()
    private val reads = MacRequests<AgentStatusReply>(STATUS_TIMEOUT_MS)

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onAgentStatus = { reqId, reply -> reads.deliver(reqId, reply) }
    }

    override fun reset() {
        mutable.value = emptyMap()
        reads.failAll()
    }

    override fun onConnectionReset() = reads.failAll()

    /** The Mac can read Claude Code's /status for a tab running [cli]. */
    fun canReadStatus(cli: String): Boolean =
        cli == "claude" && client?.hostFeatures?.contains(LpmClient.AGENT_STATUS_FEATURE) == true

    /** Whether the chat of a tab running [cli] answers [command] itself. */
    fun answersInChat(command: ChatCommand, cli: String): Boolean = when (command) {
        ChatCommand.Rewind -> session.store<ConversationStore>().canRewind(cli)
        ChatCommand.Status -> canReadStatus(cli)
    }

    fun ask(command: ChatCommand, terminal: String) = mutable.update { it + (terminal to command) }

    /** The command asked for [terminal], once: the chat opens it and it's gone. */
    fun take(terminal: String): ChatCommand? {
        val command = mutable.value[terminal] ?: return null
        mutable.update { it - terminal }
        return command
    }

    /** What Claude Code's /status says in [terminal]. */
    suspend fun readStatus(terminal: String, project: String): AgentStatusReply {
        val client = client ?: return AgentStatusReply.Failed(MacRequestError.Disconnected.message)
        return when (val answer = reads.ask { client.agentStatus(project, terminal, it) }) {
            is MacAnswer.Reply -> answer.value
            is MacAnswer.None -> AgentStatusReply.Failed(answer.why.message)
        }
    }

    private companion object {
        /** The Mac opens the panel, scrolls it to the end and closes it again. */
        const val STATUS_TIMEOUT_MS = 20_000L
    }
}
