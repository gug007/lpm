package cx.lpm.mobile.feature.projects.duplicate

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.CopiesLeft
import cx.lpm.mobile.core.model.CopiesRequest
import cx.lpm.mobile.core.model.CopiesStopped
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class CopiesStoppedUiState(
    val stopped: CopiesStopped? = null,
    /** What the Duplicate sheet opens again with, its project as the Mac lists it now. */
    val again: CopiesRequest? = null
)

/** The copies a session's Mac stopped making, and the ways to make them. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = CopiesStoppedViewModel.Factory::class)
class CopiesStoppedViewModel @AssistedInject constructor(
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val projects: ProjectsStore? get() = sessions[sessionKey]?.store()

    val uiState: StateFlow<CopiesStoppedUiState> = sessions.session(sessionKey)
        .flatMapLatest { session ->
            session?.store<ProjectsStore>()?.state?.map { s ->
                CopiesStoppedUiState(
                    stopped = s.copiesStopped,
                    again = s.copiesAgain?.let {
                        it.copy(project = s.project(it.project.name) ?: it.project)
                    }
                )
            } ?: flowOf(CopiesStoppedUiState())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), CopiesStoppedUiState())

    fun resume(left: CopiesLeft) {
        projects?.resumeCopies(left)
    }

    fun dismiss() {
        projects?.dismissCopiesStopped()
    }

    fun closeAgain() {
        projects?.closeCopiesAgain()
    }

    @AssistedFactory
    interface Factory {
        fun create(sessionKey: SessionKey): CopiesStoppedViewModel
    }
}
