package cx.lpm.mobile.feature.commands.other

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.commands.CommandOutcome
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SkillChanges
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** What an update changes in a skill, once the Mac read it; [failed] when it couldn't. */
data class SkillChangesUiState(val changes: SkillChanges? = null, val failed: String? = null) {
    val problem: String? get() = failed ?: changes?.problem

    val loading: Boolean get() = changes == null && failed == null
}

/** Reads what a skill's newer version changes, once as its screen opens. */
@HiltViewModel(assistedFactory = SkillChangesViewModel.Factory::class)
class SkillChangesViewModel @AssistedInject constructor(
    @Assisted("project") project: String,
    @Assisted("name") name: String,
    @Assisted session: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val mutableState = MutableStateFlow(SkillChangesUiState())

    val uiState: StateFlow<SkillChangesUiState> = mutableState.asStateFlow()

    init {
        sessions[session]?.store<LpmCommandsStore>()?.let { store ->
            viewModelScope.launch {
                mutableState.value = when (val outcome = store.changes(project, name)) {
                    is CommandOutcome.Done -> SkillChangesUiState(changes = outcome.value)
                    is CommandOutcome.Failed -> SkillChangesUiState(failed = outcome.error)
                }
            }
        }
    }

    @AssistedFactory
    interface Factory {
        fun create(
            @Assisted("project") project: String,
            @Assisted("name") name: String,
            session: SessionKey
        ): SkillChangesViewModel
    }
}
