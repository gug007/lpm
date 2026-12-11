package cx.lpm.mobile.feature.projects.startcheck

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.startcheck.StartCheckState
import cx.lpm.mobile.core.data.startcheck.StartCheckStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.StartItem
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

/** One session's start that waits on something missing, for the sheet over the app. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = StartCheckViewModel.Factory::class)
class StartCheckViewModel @AssistedInject constructor(
    @Assisted private val session: SessionKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val store: StartCheckStore? get() = sessions[session]?.store()

    val uiState: StateFlow<StartCheckState> = sessions.session(session)
        .flatMapLatest { it?.store<StartCheckStore>()?.state ?: flowOf(StartCheckState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StartCheckState())

    fun fix(item: StartItem) = store?.fix(item) ?: Unit

    fun recheck() = store?.recheck() ?: Unit

    fun checkAgain() = store?.checkAgain() ?: Unit

    fun start() = store?.start() ?: Unit

    fun dismiss() = store?.dismiss() ?: Unit

    fun madeFileShown() = store?.madeFileShown() ?: Unit

    @AssistedFactory
    interface Factory {
        fun create(session: SessionKey): StartCheckViewModel
    }
}
