package cx.lpm.mobile.wear.working

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.watch.WatchWorking
import cx.lpm.mobile.wear.data.PhoneLink
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

@HiltViewModel
class WorkingViewModel @Inject constructor(phone: PhoneLink) : ViewModel() {
    val working: StateFlow<WatchWorking?> = phone.glance.map { it?.working }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), phone.glance.value?.working)
}
