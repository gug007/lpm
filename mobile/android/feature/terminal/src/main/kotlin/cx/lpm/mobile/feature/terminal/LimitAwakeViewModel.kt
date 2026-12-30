package cx.lpm.mobile.feature.terminal

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.mac.KeepAwakeState
import cx.lpm.mobile.core.data.mac.KeepAwakeStore
import cx.lpm.mobile.core.data.mac.hold
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import java.time.Instant
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class LimitAwakeState(
    val keepAwake: KeepAwakeState = KeepAwakeState(),
    /** How a sentence names the Mac ("Studio Mac", "your Mac"). */
    val macLabel: String = ""
)

/** Whether the Mac stays awake for what a limit bar continues at the reset. */
@HiltViewModel(assistedFactory = LimitAwakeViewModel.Factory::class)
class LimitAwakeViewModel @AssistedInject constructor(
    @Assisted key: SessionKey,
    sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: SessionKey): LimitAwakeViewModel
    }

    private val session = sessions[key]
    private val store = session?.store<KeepAwakeStore>()

    val state: StateFlow<LimitAwakeState> = if (session == null || store == null) {
        flowOf(LimitAwakeState())
    } else {
        combine(store.state, session.link.views) { keepAwake, view ->
            LimitAwakeState(keepAwake, view.macLabel)
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), LimitAwakeState())

    fun hold(continues: LimitStop.Continues) {
        store?.hold(continues.id, Instant.ofEpochMilli(continues.at), clock.instant())
    }
}

@Composable
internal fun limitAwakeViewModel(session: SessionKey): LimitAwakeViewModel =
    hiltViewModel<LimitAwakeViewModel, LimitAwakeViewModel.Factory>(key = "limit-awake-$session") {
        it.create(session)
    }
