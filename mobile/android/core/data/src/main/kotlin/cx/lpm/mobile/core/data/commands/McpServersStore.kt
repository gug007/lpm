package cx.lpm.mobile.core.data.commands

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.mcpServer
import cx.lpm.mobile.core.data.client.mcpServerEnabled
import cx.lpm.mobile.core.data.client.mcpServerRemove
import cx.lpm.mobile.core.data.client.mcpServerSave
import cx.lpm.mobile.core.data.client.mcpServers
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpServerForm
import cx.lpm.mobile.core.model.McpServerInput
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.protocol.McpServersInbound
import java.util.concurrent.atomic.AtomicLong
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** What an MCP server change says, at the foot of the screen for a few seconds. */
data class McpToast(
    val text: String,
    val failed: Boolean = false,
    /** A line under [text] that says more. */
    val detail: String? = null,
    val actions: List<McpToastAction> = emptyList(),
    val id: Long = nextToastId.getAndIncrement()
)

/** A toast's button. */
class McpToastAction(val label: String, val run: () -> Unit)

private val nextToastId = AtomicLong(1)

/** Each project's list as the Mac last sent it ("" is the global one alone), and why one failed. */
data class McpServersState(
    val lists: Map<String, McpServerList> = emptyMap(),
    /** Why a project's list couldn't be read, while none was. */
    val failure: Map<String, String> = emptyMap(),
    val toast: McpToast? = null
)

/**
 * The MCP servers per project, and the requests that read and change them (PROTOCOL.md,
 * MCP servers; iOS `McpServersStore`). Replies are paired with their request by `reqId`.
 */
class McpServersStore(internal val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(McpServersState())
    val state: StateFlow<McpServersState> = mutable.asStateFlow()

    private val requests = MacRequests<McpServersInbound.Reply>(TIMEOUT_MS)
    private val client: LpmClient? get() = session.client

    // Projects a screen is showing, so a change push or a reconnect refreshes just those.
    private val watched = mutableMapOf<String, Int>()
    private val loading = mutableSetOf<String>()

    // Asked again while a read was out: read once more when it lands.
    private val stale = mutableSetOf<String>()

    /** The Mac reads and writes the MCP servers its agents start. */
    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.MCP_SERVERS_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onMcpServers = { frame ->
            when (frame) {
                is McpServersInbound.Reply -> requests.deliver(frame.reqId, frame)
                is McpServersInbound.Changed -> changed()
            }
        }
    }

    override fun reset() {
        requests.failAll()
        watched.clear()
        loading.clear()
        stale.clear()
        mutable.value = McpServersState()
    }

    /** The socket was replaced: nothing in flight can still answer. */
    override fun onConnectionReset() {
        requests.failAll()
        loading.clear()
        stale.clear()
        watched.keys.toList().forEach(::load)
    }

    fun open(project: String) {
        watched[project] = (watched[project] ?: 0) + 1
        load(project)
        loadAgents(project)
    }

    fun close(project: String) {
        val n = watched[project] ?: return
        if (n > 1) watched[project] = n - 1 else watched.remove(project)
    }

    fun load(project: String) {
        if (!loading.add(project)) {
            stale.add(project)
            return
        }
        session.scope.launch {
            try {
                when (val outcome = request { c, reqId -> c.mcpServers(project, reqId) }) {
                    is McpOutcome.Done -> mutable.update { s ->
                        s.copy(
                            lists =
                                outcome.reply.servers?.let { s.lists + (project to it) } ?: s.lists,
                            failure = s.failure - project
                        )
                    }

                    is McpOutcome.Failed -> mutable.update { s ->
                        if (project in
                            s.lists
                        ) {
                            s
                        } else {
                            s.copy(failure = s.failure + (project to outcome.error))
                        }
                    }
                }
            } finally {
                loading.remove(project)
                if (stale.remove(project)) load(project)
            }
        }
    }

    /** The list read again now, or null when it can't be. */
    suspend fun reread(project: String): McpServerList? {
        val outcome = request { c, reqId -> c.mcpServers(project, reqId) }
        val servers = (outcome as? McpOutcome.Done)?.reply?.servers ?: return null
        mutable.update { it.copy(lists = it.lists + (project to servers)) }
        return servers
    }

    /** One server as its edit screen shows it, or the sentence saying why not. */
    suspend fun form(project: String, key: String): McpOutcome<McpServerForm> =
        when (val outcome = request { c, reqId -> c.mcpServer(project, key, reqId) }) {
            is McpOutcome.Done -> outcome.reply.form?.let { McpOutcome.Done(it) }
                ?: McpOutcome.Failed(GONE)

            is McpOutcome.Failed -> outcome
        }

    suspend fun save(project: String, input: McpServerInput): McpOutcome<Unit> =
        change(project) { c, reqId -> c.mcpServerSave(project, input, reqId) }

    suspend fun remove(project: String, row: McpServerRow): McpOutcome<Unit> =
        change(project) { c, reqId -> c.mcpServerRemove(project, row.key, row.base, reqId) }

    /** The row's switch, or with [agent] only that agent's (Codex: every project). */
    suspend fun setOn(
        project: String,
        row: McpServerRow,
        on: Boolean,
        agent: McpAgent? = null
    ): McpOutcome<Unit> =
        change(project) { c, reqId -> c.mcpServerEnabled(project, row.key, on, agent, reqId) }

    fun show(text: String, failed: Boolean = false) = show(McpToast(text, failed))

    fun show(toast: McpToast) {
        mutable.update { it.copy(toast = toast) }
    }

    fun dismiss(id: Long) {
        mutable.update { if (it.toast?.id == id) it.copy(toast = null) else it }
    }

    /**
     * A server changed somewhere. A global one shows in every project, so every list on
     * screen is read again, whatever project the push names.
     */
    private fun changed() {
        watched.keys.toList().forEach(::load)
    }

    private suspend fun change(
        project: String,
        send: (LpmClient, String) -> Unit
    ): McpOutcome<Unit> = when (val outcome = request(send)) {
        is McpOutcome.Done -> {
            outcome.reply.servers?.let { fresh ->
                mutable.update {
                    it.copy(
                        lists =
                            it.lists + (project to fresh)
                    )
                }
            }
            McpOutcome.Done(Unit)
        }

        is McpOutcome.Failed -> outcome
    }

    private suspend fun request(
        send: (LpmClient, String) -> Unit
    ): McpOutcome<McpServersInbound.Reply> {
        val c = client ?: return McpOutcome.Failed(LpmCommandsStore.DISCONNECTED)
        return when (val answer = requests.ask { reqId -> send(c, reqId) }) {
            is MacAnswer.Reply -> answer.value.error?.let { McpOutcome.Failed(errorText(it)) }
                ?: McpOutcome.Done(answer.value)

            is MacAnswer.None -> McpOutcome.Failed(answer.why.message)
        }
    }

    companion object {
        /** The Mac's answer to a save made with a form read before its file changed. */
        const val CHANGED_ELSEWHERE =
            "It changed in its file since you opened it, so nothing was saved. Here it is as it is now."

        /** The same to someone with changes in the form, which stay. */
        const val EDIT_KEPT = "It changed in its file since you opened it, so nothing was saved. " +
            "Your edit is still here: save again to replace what's there now."
        const val EDIT_KEPT_GONE =
            "It was removed from its file since you opened it, so nothing was saved. " +
                "Your edit is still here: save again to add it back."
        private const val GONE = "That server isn't there any more."
        private const val TIMEOUT_MS = 30_000L

        /** What a failed request says: the Mac's sentence, or for "modified" what happened. */
        fun errorText(error: String): String = if (error == "modified") CHANGED_ELSEWHERE else error
    }
}

/** What a request came back with, or the sentence saying why there is none. */
sealed interface McpOutcome<out T> {
    data class Done<T>(val reply: T) : McpOutcome<T>

    data class Failed(val error: String) : McpOutcome<Nothing>
}
