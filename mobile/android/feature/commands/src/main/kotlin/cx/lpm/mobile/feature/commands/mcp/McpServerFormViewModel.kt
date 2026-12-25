package cx.lpm.mobile.feature.commands.mcp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.commands.McpOutcome
import cx.lpm.mobile.core.data.commands.McpServersStore
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The server an edit screen is for: a new one in a group, or one by its row key. */
sealed interface McpEditing {
    data class New(val group: McpGroup) : McpEditing

    data class Server(val key: String) : McpEditing
}

data class McpFormUiState(
    /** Null while the server is read. */
    val draft: McpDraft? = null,
    val list: McpServerList? = null,
    val saving: Boolean = false,
    val pasting: Boolean = false,
    val toast: McpToast? = null,
    /** The screen is done and closes. */
    val closed: Boolean = false
)

/**
 * One MCP server's edit screen (iOS `McpServerFormScreen`): reads it, follows it while
 * untouched, saves it into each agent's own file and reads it back, or removes it.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = McpServerFormViewModel.Factory::class)
class McpServerFormViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val session: SessionKey,
    @Assisted private val editing: McpEditing,
    private val sessions: MacSessions
) : ViewModel() {
    private val mutable = MutableStateFlow(McpFormUiState())
    val uiState: StateFlow<McpFormUiState> = mutable.asStateFlow()

    private val store: McpServersStore? get() = sessions[session]?.store()

    init {
        sessions.session(session)
            .flatMapLatest { s -> s?.store<McpServersStore>()?.state ?: flowOf(null) }
            .onEach { s -> mutable.update { it.copy(toast = s?.toast) } }
            .map { it?.lists?.get(project) }
            .distinctUntilChanged()
            .onEach { list ->
                mutable.update { it.copy(list = list) }
                follow(list)
            }
            .launchIn(viewModelScope)
        start()
    }

    fun edit(change: (McpDraft) -> McpDraft) {
        mutable.update { s -> s.copy(draft = s.draft?.let(change)) }
    }

    fun setPasting(on: Boolean) {
        mutable.update { it.copy(pasting = on) }
    }

    fun close() {
        mutable.update { it.copy(closed = true) }
    }

    fun dismissToast(id: Long) {
        store?.dismiss(id)
    }

    private fun start() {
        when (editing) {
            is McpEditing.New -> {
                val hasProject = store?.state?.value?.lists?.get(project)?.hasProject == true
                mutable.update {
                    it.copy(draft = McpDraft.new(hasProject).copy(group = editing.group))
                }
            }

            is McpEditing.Server -> viewModelScope.launch {
                when (val outcome = store?.form(project, editing.key)) {
                    is McpOutcome.Done -> mutable.update {
                        it.copy(draft = McpDraft.of(outcome.reply))
                    }

                    is McpOutcome.Failed -> {
                        store?.show(outcome.error, failed = true)
                        close()
                    }

                    null -> close()
                }
            }
        }
    }

    /** Reads [key] again as saved, or closes when it can't be. */
    private suspend fun reopen(key: String) {
        when (val outcome = store?.form(project, key)) {
            is McpOutcome.Done -> mutable.update { it.copy(draft = McpDraft.of(outcome.reply)) }
            else -> close()
        }
    }

    /**
     * An untouched form follows its server when the list is read again (an agent, the
     * desktop or another phone changed it), and closes once it's gone.
     */
    private fun follow(list: McpServerList?) {
        val draft = mutable.value.draft ?: return
        val original = draft.original ?: return
        if (list == null || draft.isDirty) return
        val row = list.servers.firstOrNull { it.key == original.key }
        if (row == null) {
            close()
            return
        }
        val moved = row.sources.size != original.base.size ||
            row.sources.any { original.base[it.id] != it.fingerprint }
        if (moved) viewModelScope.launch { reopen(original.key) }
    }

    /** Saves the form as it is, saying [done] once it's saved; [leaving] then closes it. */
    fun write(done: String, leaving: Boolean = false) {
        val store = store ?: return
        val draft = mutable.value.draft ?: return
        val input = draft.input
        mutable.update { it.copy(saving = true) }
        viewModelScope.launch {
            try {
                when (val outcome = store.save(project, input)) {
                    is McpOutcome.Done -> {
                        store.show(done)
                        if (leaving) close() else reopen("${input.group.wire}:${input.name}")
                    }

                    is McpOutcome.Failed -> refused(store, draft, outcome.error)
                }
            } finally {
                mutable.update { it.copy(saving = false) }
            }
        }
    }

    /** Says why [draft] wasn't saved, and reads its server again when its file had changed. */
    private suspend fun refused(store: McpServersStore, draft: McpDraft, error: String) {
        val original = draft.original.takeIf { error == McpServersStore.CHANGED_ELSEWHERE }
        if (original != null && draft.isDirty) {
            keepEdit(store, original.key)
            return
        }
        store.show(error, failed = true)
        if (original != null) {
            store.load(project)
            reopen(original.key)
        }
    }

    /** The edit stays, over the server as its files hold it now. */
    private suspend fun keepEdit(store: McpServersStore, key: String) {
        val now = store.reread(project)
        val gone = now != null && now.servers.none { it.key == key }
        val form = if (gone) null else (store.form(project, key) as? McpOutcome.Done)?.reply
        if (gone || form != null) edit { it.rebased(form) }
        val said = if (gone) McpServersStore.EDIT_KEPT_GONE else McpServersStore.EDIT_KEPT
        store.show(said, failed = true)
    }

    fun remove(row: McpServerRow, done: String) {
        val store = store ?: return
        viewModelScope.launch {
            when (val outcome = store.remove(project, row)) {
                is McpOutcome.Done -> {
                    store.show(done)
                    close()
                }

                is McpOutcome.Failed -> store.show(outcome.error, failed = true)
            }
        }
    }

    @AssistedFactory
    interface Factory {
        fun create(
            project: String,
            session: SessionKey,
            editing: McpEditing
        ): McpServerFormViewModel
    }
}
