package cx.lpm.mobile.feature.actions.runafter

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.runafter.RunAfterState
import cx.lpm.mobile.core.data.runafter.RunAfterStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class RunAfterUiState(
    /** What the action can wait for, the wait being replaced left out; null while it's asked. */
    val options: List<RunAfterOption>? = null,
    /** Why the Mac couldn't say, shown in place of an empty list. */
    val error: String? = null
)

/**
 * What an action can wait for right now (iOS `RunAfterSheet`), asked of the Mac as the
 * sheet opens; CI asks GitHub, so it can take a few seconds. [current] is the wait being
 * replaced: its option is left out.
 */
@HiltViewModel(assistedFactory = RunAfterViewModel.Factory::class)
class RunAfterViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val action: Action,
    @Assisted private val current: RunAfterWait?,
    @Assisted sessionKey: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val store: RunAfterStore? = sessions[sessionKey]?.store()
    private val key = RunAfterWait.key(project, action.name)

    val uiState: StateFlow<RunAfterUiState> = (store?.state ?: flowOf(RunAfterState()))
        .map(::uiState)
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            uiState(store?.state?.value)
        )

    init {
        store?.loadOptions(project, action.name)
    }

    fun arm(option: RunAfterOption, values: Map<String, String>) {
        store?.arm(project, action, option, values)
    }

    private fun uiState(state: RunAfterState?): RunAfterUiState = RunAfterUiState(
        options = state?.options?.get(key)?.filter { current?.waitsOn(it) != true },
        error = state?.optionErrors?.get(key)
    )

    @AssistedFactory
    interface Factory {
        fun create(
            project: String,
            action: Action,
            current: RunAfterWait?,
            session: SessionKey
        ): RunAfterViewModel
    }
}
