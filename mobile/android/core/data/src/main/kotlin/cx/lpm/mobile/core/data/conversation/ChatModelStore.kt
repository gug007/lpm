package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.chatModel
import cx.lpm.mobile.core.data.client.setChatModel
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.ChatModel
import cx.lpm.mobile.core.protocol.Inbound
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class ChatModelState(
    /** What each open chat's agent runs on, by terminal. */
    val known: Map<String, ChatModel> = emptyMap(),
    /** The tabs whose agent is being switched to another model or level. */
    val switching: Set<String> = emptySet()
)

/**
 * What the agents of open chats run on (iOS `ChatModels`), asked for as a chat opens and as
 * its agent starts or ends a turn.
 */
class ChatModelStore(private val session: MacSession) : SessionStore {
    private val requests = MacRequests<Inbound.ChatModelReply>(REQUEST_TIMEOUT_MS)
    private val mutable = MutableStateFlow(ChatModelState())
    val state: StateFlow<ChatModelState> = mutable.asStateFlow()

    private val client: LpmClient?
        get() = session.client?.takeIf { LpmClient.CHAT_MODEL_FEATURE in it.hostFeatures }

    override fun wire(client: LpmClient) {
        client.onChatModel = { requests.deliver(it.reqId, it) }
    }

    override fun reset() {
        requests.failAll()
        mutable.value = ChatModelState()
    }

    override fun onConnectionReset() = requests.failAll()

    suspend fun look(terminal: String, project: String) {
        val client = client ?: return
        val reply = requests.request { client.chatModel(project, terminal, it) } ?: return
        // A no from the Mac: the agent has quit, or isn't one with a model to switch. It
        // says nothing when it couldn't tell.
        mutable.update {
            when {
                terminal in it.switching || reply.error?.isEmpty() == true -> it
                else -> it.copy(known = it.known.with(terminal, reply.model))
            }
        }
    }

    /** Switches the agent to [model] or [effort], the other empty; what went wrong, or null. */
    suspend fun pick(
        terminal: String,
        project: String,
        model: String = "",
        effort: String = ""
    ): String? {
        val client = client ?: return null
        if (terminal in state.value.switching) return null
        mutable.update { it.copy(switching = it.switching + terminal) }
        try {
            return when (
                val answer = requests.ask(SWITCH_TIMEOUT_MS) {
                    client.setChatModel(project, terminal, model, effort, it)
                }
            ) {
                is MacAnswer.Reply -> {
                    answer.value.model?.let { now ->
                        mutable.update { it.copy(known = it.known + (terminal to now)) }
                    }
                    answer.value.error
                }

                is MacAnswer.None -> answer.why.message
            }
        } finally {
            mutable.update { it.copy(switching = it.switching - terminal) }
        }
    }

    private fun Map<String, ChatModel>.with(terminal: String, model: ChatModel?) =
        if (model == null) this - terminal else this + (terminal to model)

    private companion object {
        const val REQUEST_TIMEOUT_MS = 12_000L

        /** Codex's picker is walked a list at a time, and Claude can ask before it switches. */
        const val SWITCH_TIMEOUT_MS = 50_000L
    }
}
