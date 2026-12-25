package cx.lpm.mobile.feature.commands.mcp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.commands.McpOutcome
import cx.lpm.mobile.core.data.commands.McpServersStore
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.commands.McpToastAction
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** The MCP servers view of the Skills screen, as its rows draw it. */
data class McpServersUiState(
    val list: McpServerList? = null,
    val failure: String? = null,
    val toast: McpToast? = null,
    val query: String = "",
    /** The project's name as the sidebar shows it, for the "+" buttons' labels. */
    val projectLabel: String = "",
    /** Each row whose switch is flipped and waiting on the Mac, by key, as flipped. */
    val flipping: Map<String, Boolean> = emptyMap()
)

/**
 * A project's MCP servers (iOS `McpServersScreen`): its own and the global ones, each
 * switchable, copied as JSON or removed. Words shown when something is done come from
 * the screen, which knows them in the reader's language.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = McpServersViewModel.Factory::class)
class McpServersViewModel @AssistedInject constructor(
    @Assisted val project: String,
    @Assisted private val session: SessionKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val query = MutableStateFlow("")
    private val flipping = MutableStateFlow<Map<String, Boolean>>(emptyMap())

    internal val store: McpServersStore? get() = sessions[session]?.store()

    /** The Mac reads and writes the MCP servers its agents start: its `features` has "mcpServers". */
    val available: Boolean get() = store?.available == true

    val uiState: StateFlow<McpServersUiState> = sessions.session(session)
        .flatMapLatest { s ->
            val mcp =
                s?.store<McpServersStore>()?.state
                    ?: return@flatMapLatest flowOf(McpServersUiState())
            combine(mcp, s.store<ProjectsStore>().state, query, flipping) {
                    state,
                    projects,
                    q,
                    flips
                ->
                McpServersUiState(
                    list = state.lists[project],
                    failure = state.failure[project],
                    toast = state.toast,
                    query = q,
                    projectLabel = projects.project(project)?.label ?: project,
                    flipping = flips
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), McpServersUiState())

    fun open() {
        store?.open(project)
    }

    fun close() {
        store?.close(project)
    }

    fun load() {
        store?.load(project)
    }

    /** Pull to refresh asks again and keeps its spinner up a moment. */
    suspend fun refresh() {
        load()
        delay(REFRESH_SETTLE_MS)
    }

    fun search(text: String) {
        query.value = text
    }

    fun show(text: String) {
        store?.show(text)
    }

    fun dismissToast(id: Long) {
        store?.dismiss(id)
    }

    /**
     * The row's switch, or with [agent] only that agent's; [say] words what it did from the
     * row as it is afterwards. An agent it leaves on gets a button that turns it off too.
     */
    fun setOn(
        row: McpServerRow,
        on: Boolean,
        agent: McpAgent?,
        say: (McpServerRow, Boolean, McpAgent?) -> McpSwitched
    ) {
        val store = store ?: return
        if (agent == null) flipping.value += row.key to on
        viewModelScope.launch {
            when (val outcome = store.setOn(project, row, on, agent)) {
                is McpOutcome.Done -> {
                    val now = store.state.value.lists[project]?.servers
                        ?.firstOrNull { it.key == row.key } ?: row
                    val said = say(now, on, agent)
                    val action = said.turnOff?.let { label ->
                        McpToastAction(label) { setOn(now, on = false, said.still, say) }
                    }
                    store.show(McpToast(said.text, detail = said.detail, action = action))
                }

                is McpOutcome.Failed -> store.show(outcome.error, failed = true)
            }
            if (agent == null) flipping.value -= row.key
        }
    }

    /** Puts the server's shareable JSON on the clipboard through [copy], then says [done]. */
    fun copyJson(row: McpServerRow, done: String, copy: (String) -> Unit) {
        val store = store ?: return
        viewModelScope.launch {
            when (val outcome = store.form(project, row.key)) {
                is McpOutcome.Done -> {
                    copy(outcome.reply.json)
                    store.show(done)
                }

                is McpOutcome.Failed -> store.show(outcome.error, failed = true)
            }
        }
    }

    fun remove(row: McpServerRow, done: String) {
        val store = store ?: return
        viewModelScope.launch {
            when (val outcome = store.remove(project, row)) {
                is McpOutcome.Done -> store.show(done)
                is McpOutcome.Failed -> store.show(outcome.error, failed = true)
            }
        }
    }

    @AssistedFactory
    interface Factory {
        fun create(project: String, session: SessionKey): McpServersViewModel
    }

    private companion object {
        const val REFRESH_SETTLE_MS = 600L
    }
}
