package cx.lpm.mobile.wear.needsyou

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchWorking
import cx.lpm.mobile.wear.data.PhoneLink
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class NeedsYouUiState(
    val items: List<WatchItem> = emptyList(),
    /** The agents at work as that list came, which grow old on their own clock. */
    val working: WatchWorking? = null,
    /** When the phone sent the list. */
    val updated: Long? = null,
    val loading: Boolean = false,
    /** The phone has no Mac to hear from. */
    val noMac: Boolean = false,
    val problem: String? = null
)

/** The watch app's one list (iOS `NeedsYouView`), refreshed each time it comes on screen. */
@HiltViewModel
class NeedsYouViewModel @Inject constructor(private val phone: PhoneLink) : ViewModel() {
    val uiState: StateFlow<NeedsYouUiState> =
        combine(phone.glance, phone.status) { glance, status ->
            NeedsYouUiState(
                items = glance?.items.orEmpty(),
                working = glance?.working,
                updated = glance?.updated,
                loading = status.loading,
                noMac = glance?.noMac == true,
                problem = status.problem
            )
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), NeedsYouUiState())

    fun refresh() {
        viewModelScope.launch { phone.refresh() }
    }
}
