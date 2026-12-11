package cx.lpm.mobile.feature.mac.signin

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.lock.AppLock
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.feature.mac.data.SignInState
import cx.lpm.mobile.feature.mac.data.SignInStore
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class SignInUiState(
    val signin: SignInState = SignInState(),
    /** How a sentence names the Mac ("Studio Mac", "your Mac"). */
    val macLabel: String = "",
    /** What Stop Agent Sign-ins' question calls the Mac ("Studio Mac", "the Mac"). */
    val macName: String = "",
    /** The shown request's project as the projects list names it; another computer's keeps its id. */
    val projectLabel: String = ""
)

/**
 * One session's waiting `lpm signin` requests, for the sheet over the app, and Stop
 * Agent Sign-ins in the Mac menu.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = SignInViewModel.Factory::class)
class SignInViewModel @AssistedInject constructor(
    @Assisted val session: SessionKey,
    private val sessions: MacSessions,
    private val lock: AppLock
) : ViewModel() {
    private val store: SignInStore? get() = sessions[session]?.store()

    val uiState: StateFlow<SignInUiState> = sessions.session(session)
        .flatMapLatest { s ->
            s?.let {
                combine(
                    it.store<SignInStore>().state,
                    it.link.views,
                    it.state,
                    it.store<ProjectsStore>().state
                ) { signin, view, s, projects ->
                    val shown = signin.shown
                    SignInUiState(
                        signin = signin,
                        macLabel = view.macLabel,
                        macName = s.activeRecord?.displayName ?: "the ${view.noun}",
                        projectLabel = when {
                            shown == null -> ""
                            shown.elsewhere -> shown.project
                            else -> projects.projectLabel(shown.project)
                        }
                    )
                }
            } ?: flowOf(SignInUiState())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SignInUiState())

    fun answer(
        request: SignInRequest,
        decision: String,
        always: Boolean = false,
        code: String? = null
    ) {
        store?.answer(request, decision, always, code, lock::ownerConfirms)
    }

    fun setAside(request: SignInRequest) {
        store?.setAside(request)
    }

    fun askToStop() {
        store?.askToStop()
    }

    fun cancelStop() {
        store?.cancelStop()
    }

    fun stopEverything() {
        store?.stopEverything()
    }

    @AssistedFactory
    interface Factory {
        fun create(session: SessionKey): SignInViewModel
    }
}

@Composable
internal fun signInViewModel(session: SessionKey): SignInViewModel =
    hiltViewModel<SignInViewModel, SignInViewModel.Factory>(key = "signin-$session") {
        it.create(session)
    }
