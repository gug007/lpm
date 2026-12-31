package cx.lpm.mobile.feature.mac.disk

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.mac.DiskState
import cx.lpm.mobile.core.data.mac.DiskStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class DiskUiState(
    val disk: DiskState = DiskState(),
    /** How the Mac is named in a sentence ("Studio Mac", "your Mac"). */
    val macLabel: String = "",
    val noun: String = "Mac",
    val ready: Boolean = false
)

/** The live Mac's disk while it's low: the card over the projects and its sheet. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class DiskViewModel @Inject constructor(private val sessions: MacSessions) : ViewModel() {
    private val store: DiskStore? get() = sessions[SessionKey.Live]?.store()

    val uiState: StateFlow<DiskUiState> = sessions.session(SessionKey.Live)
        .flatMapLatest { s ->
            s?.let {
                combine(it.store<DiskStore>().state, it.link.views, it.state) { disk, view, mac ->
                    DiskUiState(disk, view.macLabel, view.noun, mac.isReady)
                }
            } ?: flowOf(DiskUiState())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), DiskUiState())

    fun open() {
        store?.open()
    }

    fun close() {
        store?.close()
    }

    fun clean() {
        store?.clean()
    }

    fun closeNotice() {
        store?.closeNotice()
    }
}

@Composable
internal fun diskViewModel(): DiskViewModel = hiltViewModel()
