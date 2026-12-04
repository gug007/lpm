package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.ReplyFooter
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** What every conversation's replies show under them (Customize Footer), kept on the phone. */
@HiltViewModel
class ReplyFooterViewModel @Inject constructor(private val prefs: AppPreferences) : ViewModel() {
    val footer: StateFlow<ReplyFooter> = prefs.data
        .map { saved() }
        .distinctUntilChanged()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), saved())

    fun set(footer: ReplyFooter) =
        prefs.setString(PreferenceKeys.CONVERSATION_REPLY_FOOTER, footer.raw)

    private fun saved() = ReplyFooter.of(prefs.string(PreferenceKeys.CONVERSATION_REPLY_FOOTER))
}
