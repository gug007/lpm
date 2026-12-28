package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.CopyWorkState
import cx.lpm.mobile.core.data.projects.CopyWorkStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.CopyMerge
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.leaving
import cx.lpm.mobile.core.model.mergeKey
import cx.lpm.mobile.core.navigation.ProjectKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class CopyWorkUiState(
    /** The Mac answers (or it's the demo). */
    val ready: Boolean = false,
    /** The Mac says what a setup prints, and stops it. */
    val canReadSetup: Boolean = false,
    val stopping: Boolean = false,
    /** What the setup printed so far. */
    val output: String = "",
    /** The project's setup is through, or was stopped. */
    val isOver: Boolean = false,
    /** The screen's project, when it's a copy on the Mac's own disk. */
    val copy: Project? = null,
    val originalLabel: String = "",
    /** The original is listed, so it can be opened. */
    val hasOriginal: Boolean = false,
    /** Changes with the commits a merge into the original would bring. */
    val mergeKey: String? = null,
    val merge: CopyMerge? = null,
    val merging: Boolean = false,
    val outcome: CopyMergeOutcome? = null
)

/** What sets a project's copy up, and merging it into its original (iOS `CopyWorkStore`). */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = CopyWorkViewModel.Factory::class)
class CopyWorkViewModel @AssistedInject constructor(
    @Assisted private val key: ProjectKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val store: CopyWorkStore? get() = sessions[key.session]?.store()

    val uiState: StateFlow<CopyWorkUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::state) ?: flowOf(CopyWorkUiState()) }
        .distinctUntilChanged()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), CopyWorkUiState())

    /** The setup's output is on screen: held here so that it stays up when the setup ends. */
    val showsOutput = MutableStateFlow(false)

    /** "Merge into …" is being asked. */
    val asksMerge = MutableStateFlow(false)

    private fun state(s: MacSession) = combine(
        s.state.map { it.isReady }.distinctUntilChanged(),
        s.store<ProjectsStore>().state,
        s.store<GitStore>().state,
        s.store<CopyWorkStore>().state
    ) { ready, p, git, work ->
        copyWork(p, git, work).copy(
            ready = ready,
            canReadSetup = s.store<CopyWorkStore>().canReadSetup
        )
    }

    private fun copyWork(p: ProjectsState, git: GitState, work: CopyWorkState): CopyWorkUiState {
        val name = key.project
        val project = p.project(name)
        val copy = project?.takeIf { it.isDuplicate && !it.isRemote }
        val snapshot = git.snapshots[name]
        return CopyWorkUiState(
            stopping = name in work.stopping,
            output = work.output[name].orEmpty(),
            isOver = project?.setup == null,
            copy = copy,
            originalLabel = copy?.let { p.projectLabel(it.parentName) }.orEmpty(),
            hasOriginal = copy != null && p.project(copy.parentName) != null,
            mergeKey = snapshot?.mergeKey?.takeIf { copy != null },
            merge = work.merges[name]?.leaving(snapshot)?.takeIf { copy != null },
            merging = name in work.merging,
            outcome = work.outcomes[name]
        )
    }

    fun readOutput() {
        store?.read(key.project)
    }

    fun stopReading() {
        store?.stopReading(key.project)
    }

    fun stopSetup() {
        store?.stop(key.project)
    }

    fun look() {
        store?.look(key.project)
    }

    fun merge() {
        store?.merge(key.project)
    }

    fun outcomeRead() {
        store?.outcomeRead(key.project)
    }

    @AssistedFactory
    interface Factory {
        fun create(key: ProjectKey): CopyWorkViewModel
    }
}

/** The one the project screen's parts share. */
@Composable
internal fun copyWorkViewModel(key: ProjectKey): CopyWorkViewModel =
    hiltViewModel<CopyWorkViewModel, CopyWorkViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
