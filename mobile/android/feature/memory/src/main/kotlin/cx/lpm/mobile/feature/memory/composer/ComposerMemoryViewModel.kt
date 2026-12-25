package cx.lpm.mobile.feature.memory.composer

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.MemorySession
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.memory.data.MemoryState
import cx.lpm.mobile.feature.memory.data.MemoryStore
import cx.lpm.mobile.feature.memory.format.MemorySharing
import cx.lpm.mobile.feature.memory.format.memoryInvocation
import cx.lpm.mobile.feature.memory.format.memorySharing
import cx.lpm.mobile.feature.memory.format.relativeMemoryTime
import cx.lpm.mobile.feature.memory.search.MEMORY_SEARCH_FROM
import cx.lpm.mobile.feature.memory.search.searched
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** One saved session in the picker: its title and when it was last written. */
@Immutable
data class PickerRowUi(
    val name: String,
    val title: String,
    val updated: String,
    /** Where its text says what was searched for, when its title doesn't. */
    val found: String = ""
)

@Immutable
data class ComposerMemoryUiState(
    val sessions: List<PickerRowUi> = emptyList(),
    /** The rows the search leaves; all of them while it's empty. */
    val visible: List<PickerRowUi> = emptyList(),
    val query: String = "",
    /** The Mac is still looking through the whole text of each session. */
    val searching: Boolean = false,
    val searchError: String? = null,
    /** Who else loses a session deleted here. */
    val sharing: MemorySharing? = null,
    val loading: Boolean = true,
    val feedback: HapticCue? = null
) {
    val searchable: Boolean get() = sessions.size >= MEMORY_SEARCH_FROM || query.isNotEmpty()
}

/**
 * The composer's memory picker (iOS `ComposerMemorySheet`): ask the agent to remember
 * this conversation, or hand it a saved session to continue from. What it writes into
 * the field is the terminal CLI's own invocation of the lpm-memory skill.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ComposerMemoryViewModel.Factory::class)
class ComposerMemoryViewModel @AssistedInject constructor(
    @Assisted("project") private val project: String,
    @Assisted("cli") private val cli: String,
    @Assisted private val session: SessionKey,
    private val sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    private val store: MemoryStore? get() = sessions[session]?.store()
    private val query = MutableStateFlow("")
    private var asking: Job? = null

    val uiState: StateFlow<ComposerMemoryUiState> = sessions.session(session)
        .flatMapLatest { s ->
            if (s == null) return@flatMapLatest flowOf(ComposerMemoryUiState(loading = false))
            val memory = s.store<MemoryStore>()
            combine(memory.state, query, s.store<ProjectsStore>().state, memory.search.state) {
                    state,
                    text,
                    projects,
                    found
                ->
                val answer = found.answer(project, text)
                pickerState(state, text, projects, answer?.hits).copy(
                    searching = memory.search.searching(project, text),
                    searchError = answer?.error
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ComposerMemoryUiState())

    fun load() {
        store?.load(project)
    }

    fun setQuery(text: String) {
        query.value = text
        asking?.cancel()
        asking = viewModelScope.launch {
            if (text.isNotEmpty()) delay(SEARCH_DEBOUNCE_MS)
            store?.search?.ask(project, text)
        }
    }

    /** "" asks the agent to remember this conversation; a name continues that session. */
    fun invocation(session: String): String = memoryInvocation(cli, session)

    fun delete(name: String) {
        store?.delete(project, name)
    }

    private fun pickerState(
        s: MemoryState,
        text: String,
        projects: ProjectsState,
        hits: List<MemorySearchHit>?
    ): ComposerMemoryUiState {
        val now = clock.instant()
        fun row(session: MemorySession, found: String = "") = PickerRowUi(
            session.name,
            session.title,
            relativeMemoryTime(session.updatedAt, now),
            found
        )
        val all = s.sessions(project)
        return ComposerMemoryUiState(
            sessions = all.map { row(it) },
            visible = all.searched(text, hits).map { row(it.session, it.found) },
            query = text,
            sharing = memorySharing(project, projects.projects),
            // Not asked yet counts as loading, so "Nothing saved yet" doesn't flash first.
            loading = project in s.listLoading || (project !in s.lists && project !in s.listError),
            feedback = s.feedback
        )
    }

    @AssistedFactory
    interface Factory {
        fun create(
            @Assisted("project") project: String,
            @Assisted("cli") cli: String,
            session: SessionKey
        ): ComposerMemoryViewModel
    }

    private companion object {
        const val SEARCH_DEBOUNCE_MS = 300L
    }
}
