package cx.lpm.mobile.feature.memory.list

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.navigation.MemoryKey
import cx.lpm.mobile.feature.memory.data.MemoryStore
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** A project's session memory (iOS `MemoryScreen`), newest first. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = MemoryViewModel.Factory::class)
class MemoryViewModel @AssistedInject constructor(
    @Assisted val key: MemoryKey,
    private val sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    private val store: MemoryStore? get() = sessions[key.session]?.store()

    // The session a delete was asked for, so its failure can be shown.
    private val deleting = MutableStateFlow<String?>(null)

    private val query = MutableStateFlow("")
    private var asking: Job? = null

    private val initial = MemoryUiState(project = key.project)

    val uiState: StateFlow<MemoryUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::listState) ?: flowOf(initial) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)

    private fun listState(s: MacSession): Flow<MemoryUiState> {
        val store = s.store<MemoryStore>()
        return combine(
            store.state,
            store.search.state,
            s.store<ProjectsStore>().state,
            deleting,
            query
        ) { memory, found, projects, name, text ->
            val answer = found.answer(key.project, text)
            memory.listState(
                key.project,
                projects,
                name,
                clock.instant(),
                search = MemorySearchUi(
                    query = text,
                    inText = store.search.searchesText,
                    searching = store.search.searching(key.project, text),
                    error = answer?.error
                ),
                hits = answer?.hits
            )
        }
    }

    /** What the phone holds answers at once; the Mac, a moment after the typing stops. */
    fun setQuery(text: String) {
        query.value = text
        asking?.cancel()
        asking = viewModelScope.launch {
            if (text.isNotEmpty()) delay(SEARCH_DEBOUNCE_MS)
            store?.search?.ask(key.project, text)
        }
    }

    fun open() {
        store?.screenDidOpen(key.project)
    }

    fun close() {
        store?.screenDidClose(key.project)
    }

    fun retry() {
        store?.load(key.project)
    }

    suspend fun refresh() {
        store?.load(key.project)
        delay(REFRESH_SETTLE_MS)
    }

    fun delete(name: String) {
        deleting.value = name
        store?.delete(key.project, name)
    }

    fun dismissDeleteError() {
        deleting.value?.let { store?.consumeDeleteError(key.project, it) }
        deleting.value = null
    }

    @AssistedFactory
    interface Factory {
        fun create(key: MemoryKey): MemoryViewModel
    }

    private companion object {
        const val REFRESH_SETTLE_MS = 600L
        const val SEARCH_DEBOUNCE_MS = 300L
    }
}
