package cx.lpm.mobile.feature.projects.list

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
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
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.stateIn

/** The projects list's question before a copy goes, asked from another screen. */
@HiltViewModel(assistedFactory = RemoveCopyViewModel.Factory::class)
class RemoveCopyViewModel @AssistedInject constructor(
    @Assisted session: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val mac: MacSession? = sessions[session]
    private val projects: ProjectsStore? = mac?.store()
    private val removal = mac?.let { RemovalChecks(it.store(), it.store(), viewModelScope) }

    val state: StateFlow<ProjectsState> = (projects?.state ?: emptyFlow())
        .stateIn(viewModelScope, SharingStarted.Eagerly, projects?.state?.value ?: ProjectsState())

    val checks: StateFlow<Map<String, CopyRemovalCheck>> = (removal?.checks ?: emptyFlow())
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyMap())

    /** The question came up: read what only the copy holds. */
    fun check(copy: Project) {
        removal?.start(listOf(copy.name))
        projects?.loadCopyScripts(copy)
    }

    fun end() {
        removal?.end()
    }

    fun remove(copy: Project) {
        projects?.removeProject(copy)
    }

    @AssistedFactory
    interface Factory {
        fun create(session: SessionKey): RemoveCopyViewModel
    }
}
