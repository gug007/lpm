package cx.lpm.mobile.feature.projects.remove

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.loadCopyScripts
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

data class RemoveCopiesUiState(
    val copies: List<CopyRemoval>,
    /** Copies left out of several. */
    val spared: Set<String> = emptySet(),
    /** Removing waits for what the Mac says of them. */
    val holds: Boolean = true
) {
    val ticked: List<CopyRemoval> get() = copies.filter { it.project.name !in spared }
    val canRemove: Boolean get() = !holds && ticked.isNotEmpty()
}

/** The question before copies go: what goes with them, and what's to stay. */
@HiltViewModel(assistedFactory = RemoveCopiesViewModel.Factory::class)
class RemoveCopiesViewModel @AssistedInject constructor(
    @Assisted session: SessionKey,
    @Assisted names: List<String>,
    @Assisted private val merged: Boolean,
    sessions: MacSessions
) : ViewModel() {
    private data class Choices(
        val spared: Set<String> = emptySet(),
        /** Null until it's chosen here. */
        val keepsBranch: Boolean? = null
    )

    private val mac: MacSession? = sessions[session]
    private val projects: ProjectsStore? = mac?.store()

    /** As they were when asked: each leaves the list once it's removed. */
    private val asked = projects?.state?.value.let { p -> names.mapNotNull { p?.project(it) } }
    private val choices = MutableStateFlow(Choices())
    private var isRemoved = false

    val uiState: StateFlow<RemoveCopiesUiState>

    init {
        val asking = RemoveCopiesUiState(asked.map { CopyRemoval(it, null, checking = true) })
        uiState = if (mac == null || projects == null) {
            MutableStateFlow(asking)
        } else {
            val checks = RemovalChecks(mac.store(), mac.store(), asked)
            asked.forEach(projects::loadCopyScripts)
            checks.start(viewModelScope)
            combine(checks.look, projects.state, choices, ::state)
                .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), asking)
        }
    }

    private fun state(look: RemovalLook, p: ProjectsState, c: Choices): RemoveCopiesUiState {
        val copies = look.copies.map { copy ->
            val name = copy.project.name
            copy.copy(
                project = p.project(name) ?: copy.project,
                cleanup = p.copyScripts[name]?.cleanup?.takeUnless { it.held }?.command.orEmpty(),
                original = p.projectLabel(copy.project.parentName),
                merged = merged
            )
        }
        return RemoveCopiesUiState(
            copies = copies.singleOrNull()?.let { listOf(it.keeping(c.keepsBranch)) } ?: copies,
            spared = c.spared,
            holds = look.holds
        )
    }

    /** A lone worktree's branch can stay, on a Mac that can leave it. */
    private fun CopyRemoval.keeping(choice: Boolean?): CopyRemoval =
        copy(keepsBranch = branch != null && (choice ?: keepsBranchByItself))

    fun toggle(copy: Project) = choices.update {
        val name = copy.name
        it.copy(spared = if (name in it.spared) it.spared - name else it.spared + name)
    }

    fun keepBranch(keeps: Boolean) = choices.update { it.copy(keepsBranch = keeps) }

    fun remove() {
        if (isRemoved) return
        isRemoved = true
        val going = uiState.value.ticked
        val keepsBranch = going.singleOrNull()?.keepsBranch == true
        mac?.store<MergedCopiesStore>()?.remove(going.map { it.project }, keepsBranch)
    }

    @AssistedFactory
    interface Factory {
        fun create(session: SessionKey, names: List<String>, merged: Boolean): RemoveCopiesViewModel
    }
}
